/*
 * Care put aside in a garden: a care not followed for a crop, and an occurrence skipped. Members
 * set the marks and take them back; the care that is due is never stored.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, editor, id, outsider, owner, today, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const app = await loadModule('tests/database/care-marks/care-marks-modules.ts', 'care-marks-db');

let db, garden, other, rule, ownVersion;
const { user, createGarden } = activityCalls(() => db);
const crop = 'crop-tomato';

const notFollowed = (values = {}) => ({ id: id(), kind: 'not_followed', ruleId: rule, cropId: crop, ...values });

const skipped = (values = {}) => ({
  ...notFollowed(),
  kind: 'skipped',
  bedId: 'raised',
  areaIds: ['first', 'second'],
  day: '2026-03-12',
  ...values,
});

const mark = (marks, where = garden) =>
  db.query('select public.mark_garden_care($1,$2)', [where, JSON.stringify(marks)]);

const unmark = (ids, where = garden) => db.query('select public.unmark_garden_care($1,$2)', [where, ids]);

const marks = async (where = garden) =>
  (
    await db.query(
      `select id, kind, rule_id, crop_id, bed_id, area_ids, day::text, actor_id from public.garden_care_marks
       where garden_id=$1 order by mark_order`,
      [where],
    )
  ).rows;

before(async () => {
  db = await createDatabase({ today, users });
  await seedCatalogue(db);
  const made = async (sql, params) => (await db.query(sql, params)).rows[0].id;
  const family = await made("insert into public.plant_families(name) values('Solanaceae') returning id");
  const tomato = await made("insert into public.crops(name,family_id) values('Tomato',$1) returning id", [family]);
  rule = await made(
    "insert into public.care_rules(family_id,kind,name) values($1,'feeding','Top dressing') returning id",
    [family],
  );
  ownVersion = await made(
    "insert into public.care_rules(crop_id,replaces_id,kind,name) values($1,$2,'feeding','Tomato feed') returning id",
    [tomato, rule],
  );
  await user(owner);
  garden = await createGarden();
  other = await createGarden();
  await db.query("select public.share_garden($1,'editor@example.test')", [garden]);
});

beforeEach(async () => {
  await db.as(null);
  await db.exec('delete from public.garden_care_marks');
  await user(owner);
});

after(async () => {
  await db.close();
  cleanupModules();
});

test('a member puts care aside: not followed for a crop, or one occurrence skipped with its bed, areas and day', async () => {
  const ignored = notFollowed();
  const skip = skipped();
  await mark([ignored]);
  await user(editor);
  await mark([skip]);
  assert.deepEqual(await marks(), [
    {
      id: ignored.id,
      kind: 'not_followed',
      rule_id: rule,
      crop_id: crop,
      bed_id: null,
      area_ids: null,
      day: null,
      actor_id: owner,
    },
    {
      id: skip.id,
      kind: 'skipped',
      rule_id: rule,
      crop_id: crop,
      bed_id: 'raised',
      area_ids: ['first', 'second'],
      day: '2026-03-12',
      actor_id: editor,
    },
  ]);
  await user(outsider);
  assert.deepEqual(await marks(), []);
  await rejectsWith(mark([notFollowed()]), '42501');
  await rejectsWith(unmark([ignored.id]), '42501');
  await db.as(null, 'anon');
  await rejectsWith(marks(), '42501');
});

test('a mark sent again writes nothing twice, and a care is not followed for a crop once', async () => {
  const ignored = notFollowed();
  const skip = skipped();
  await mark([ignored, skip]);
  await mark([ignored, skip]);
  // The same care for the same crop under another id, and the same occurrence skipped again.
  await mark([notFollowed(), notFollowed({ cropId: 'crop-pepper' }), skipped()]);
  // In the order they were set, and within a request in the order given.
  assert.deepEqual(
    (await marks()).map(({ kind, crop_id: of }) => [kind, of]),
    [
      ['not_followed', 'crop-tomato'],
      ['skipped', 'crop-tomato'],
      ['not_followed', 'crop-pepper'],
      ['skipped', 'crop-tomato'],
    ],
  );
  // An id another garden uses is not this garden's to write.
  await rejectsWith(mark([{ ...ignored }], other), '42501');
  assert.deepEqual(await marks(other), []);
});

test('marks are taken back by their ids, in their own garden, and one already gone is no error', async () => {
  const [ignored, skip] = [notFollowed(), skipped()];
  await mark([ignored, skip]);
  await unmark([ignored.id], other);
  assert.equal((await marks()).length, 2);
  await unmark([ignored.id, id()]);
  assert.deepEqual(
    (await marks()).map((row) => row.id),
    [skip.id],
  );
  await unmark([ignored.id, skip.id]);
  assert.deepEqual(await marks(), []);
  // Followed again, the care can be put aside anew.
  await mark([ignored]);
  assert.equal((await marks()).length, 1);
});

test('a request sets as many marks as the app sends in one, and no more', async () => {
  const limit = app.MAX_CARE_MARKS_PER_REQUEST;
  assert.ok(Number.isSafeInteger(limit) && limit > 0);
  const many = (length) => Array.from({ length }, (_, n) => notFollowed({ cropId: `crop-${n}` }));
  await rejectsWith(mark(many(limit + 1)), '22023');
  assert.deepEqual(await marks(), []);
  await mark(many(limit));
  assert.equal((await marks()).length, limit);
});

test('a mark names a care rule first written and has the shape of its kind, all of a request or none', async () => {
  const wrong = [
    notFollowed({ ruleId: ownVersion }),
    notFollowed({ ruleId: id() }),
    notFollowed({ ruleId: 'top-dressing' }),
    notFollowed({ id: 'first' }),
    notFollowed({ kind: 'later' }),
    notFollowed({ cropId: ' ' }),
    notFollowed({ cropId: 7 }),
    notFollowed({ bedId: 'raised' }),
    notFollowed({ day: '2026-03-12' }),
    notFollowed({ note: 'no' }),
    skipped({ bedId: undefined }),
    skipped({ areaIds: undefined }),
    skipped({ areaIds: [] }),
    skipped({ areaIds: ['first', 'first'] }),
    skipped({ day: undefined }),
    skipped({ day: '12 March' }),
    skipped({ day: '2026-13-45' }),
    'skipped',
  ];
  for (const item of wrong) await rejectsWith(mark([notFollowed(), item]), '22023');
  await rejectsWith(mark([]), '22023');
  await rejectsWith(mark({}), '22023');
  assert.deepEqual(await marks(), []);
  // The table is written by the functions only.
  await rejectsWith(
    db.query(
      "insert into public.garden_care_marks(id,garden_id,kind,rule_id,crop_id) values($1,$2,'not_followed',$3,'x')",
      [id(), garden, rule],
    ),
    '42501',
  );
  await rejectsWith(db.query('delete from public.garden_care_marks where garden_id=$1', [garden]), '42501');
});
