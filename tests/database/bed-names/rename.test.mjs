/*
 * A bed's new name: on every day, in the drafts, in planned work and in the seedbed's history,
 * and what it refuses.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, editor, id, outsider, owner, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db;
const { one, user, save, record, createGarden, latestRecord, review } = activityCalls(() => db);

const many = async (sql, args) => (await db.query(sql, args)).rows;

const rename = async (garden, name, { seen, bedId = bed.id, request = id() } = {}) => {
  const { id: recordId, version } = seen ?? (await latestRecord(garden));
  const call = 'select * from public.rename_garden_bed($1,$2,$3,$4,$5,$6)';
  return one(call, [garden, bedId, recordId, version, request, name]);
};

const schedule = async (draft, rows) => {
  const info = await review(draft);
  const call = "select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)";
  return many(call, [
    draft.garden_id,
    draft.id,
    draft.version,
    info.baseId,
    info.baseVersion,
    id(),
    JSON.stringify(rows),
  ]);
};

const complete = async (activity, date, actual = null) => {
  const { version } = await one('select version from public.garden_activities where id=$1', [activity.id]);
  const call = "select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true,$6) as result";
  const args = [activity.garden_id, activity.id, version, id(), date, actual && JSON.stringify(actual)];
  return (await one(call, args)).result.activity;
};

const draftNow = (draft) => one('select * from public.garden_drafts where id=$1', [draft.id]);
const named = (name, more = {}) => ({ ...base, beds: [{ ...bed, name, ...more }] });
const bedNames = (scene) => scene.beds.map((item) => item.name);

const history = async (garden) =>
  (
    await many(
      `select scene, version from public.garden_records where garden_id=$1 and deleted_at is null
       order by record_date, record_order`,
      [garden],
    )
  ).map(({ scene, version }) => [...bedNames(scene), version]);

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('a new name shows on every day that had the old one, and adds no day', async () => {
  const garden = await createGarden(named('Before'));
  await record(await save(garden, named('Raised bed')), '2026-03-02');
  await record(await save(garden, named('Raised bed', { yCm: 50 })), '2026-03-03');
  const renamed = await rename(garden, '  Salad bed ');
  assert.deepEqual(bedNames(renamed.scene), ['Salad bed']);
  assert.deepEqual(await history(garden), [
    ['Before', 1],
    ['Salad bed', 2],
    ['Salad bed', 2],
  ]);
  assert.equal(renamed.id, (await latestRecord(garden)).id);
});

test('only the bed that is renamed takes the name', async () => {
  const twin = { ...bed, id: 'twin', yCm: 200 };
  const garden = await createGarden({ ...base, beds: [bed, twin] });
  const renamed = await rename(garden, 'Second', { bedId: 'twin' });
  assert.deepEqual(renamed.scene.beds, [bed, { ...twin, name: 'Second' }]);
});

test('the drafts follow, open or closed, so none proposes the old name back', async () => {
  const garden = await createGarden();
  const same = await save(garden, base);
  const closed = await save(garden, base);
  const own = await save(garden, named('My own name'));
  await record(closed, '2026-03-02');
  await one('select public.set_garden_draft_closed($1,$2,$3,true)', [garden, closed.id, closed.version]);

  await rename(garden, 'Salad bed');
  const followed = await draftNow(same);
  assert.deepEqual([bedNames(followed.document), followed.version], [['Salad bed'], same.version + 1]);
  assert.deepEqual((await review(followed)).proposals, []);
  assert.deepEqual(bedNames((await draftNow(closed)).document), ['Salad bed']);
  const kept = await draftNow(own);
  assert.deepEqual([bedNames(kept.document), kept.version], [['My own name'], own.version]);
  assert.equal((await review(kept)).proposals.length, 1);

  // What was recorded from the closed draft still counts as recorded from it.
  const open = 'select * from public.set_garden_draft_closed($1,$2,$3,false)';
  const reopened = await one(open, [garden, closed.id, (await draftNow(closed)).version]);
  assert.equal((await review(reopened)).recorded, true);
  // A page that still has the old version cannot write the old name back.
  await rejectsWith(save(garden, base, same.id, same.version), '40001');
});

test('planned work on the bed still applies, and keeps the new name', async () => {
  const garden = await createGarden();
  const draft = await save(garden, named(bed.name, { xCm: 100 }));
  const [move, care] = await schedule(draft, [
    { activityType: 'layout', plannedDate: '2026-03-03', title: 'Move', bedId: bed.id },
    { activityType: 'care', plannedDate: '2026-03-04', title: 'Weed', bedId: bed.id },
  ]);
  await rename(garden, 'Salad bed');
  const followed = await draftNow(draft);
  const { related } = await review(followed);
  assert.deepEqual(
    related.map((row) => [row.title, row.bedName, row.sourceVersion]),
    [
      ['Move', 'Salad bed', followed.version],
      ['Weed', 'Salad bed', followed.version],
    ],
  );
  const moved = await one('select planned_snapshot, activity_changes from public.garden_activities where id=$1', [
    move.id,
  ]);
  assert.deepEqual(bedNames(moved.planned_snapshot), ['Salad bed']);

  await complete(move, '2026-03-05');
  assert.deepEqual((await latestRecord(garden)).scene.beds, [{ ...bed, name: 'Salad bed', xCm: 100 }]);
  await complete(care, '2026-03-05');
  assert.deepEqual((await review(followed)).proposals, []);
});

test('a planned removal of the bed still applies', async () => {
  const garden = await createGarden();
  const draft = await save(garden, { ...base, beds: [] });
  const [removal] = await schedule(draft, [
    { activityType: 'layout', plannedDate: '2026-03-03', title: 'Remove', bedId: bed.id },
  ]);
  await rename(garden, 'Salad bed');
  await complete(removal, '2026-03-05');
  assert.deepEqual((await latestRecord(garden)).scene.beds, []);
});

test('seedlings for the bed name it anew, planned, unscheduled or transplanted', async () => {
  const area = patternArea('single', { lengthCm: 150 });
  const planted = named(bed.name, { areaPlan: patternPlan(area) });
  const garden = await createGarden(named(bed.name, { areaPlan: patternPlan(clearedGround(area)) }));
  const cropKey = area.pattern.crop.id;
  const crop = { id: cropKey, name: area.pattern.crop.name, typeVersion: 1 };
  const links = [{ bedId: bed.id, areaId: area.id, cropKey, transplantOnly: true }];
  const draft = await save(garden, { ...planted, seedbed: { links, manual: [] } });
  const source = { bedId: bed.id, bedName: bed.name, areaId: area.id, areaNumber: 1, count: 1 };
  const seedbedLines = [{ crop, planned: 1, buffer: 0, sources: [source] }];
  const batch = { cropKey, positions: ['0:0:0'], seedbedCount: 1 };
  const place = { bedId: bed.id, areaId: area.id };
  const [sowing, transplant, later] = await schedule(draft, [
    { activityType: 'seedbed_sowing', plannedDate: '2026-03-02', title: 'Sow', seedbedLines },
    {
      activityType: 'transplant',
      plannedDate: '2026-03-04',
      title: 'Plant',
      seedbedLines,
      transplantBatch: batch,
      ...place,
    },
    {
      activityType: 'transplant',
      plannedDate: '2026-03-06',
      title: 'Plant more',
      seedbedLines,
      transplantBatch: { ...batch, positions: ['0:0:1'] },
      ...place,
    },
  ]);
  const actual = [{ actual: 1, lost: 0, discarded: 0 }];
  await complete(sowing, '2026-03-02', actual);
  await complete(transplant, '2026-03-04', [{ ...actual[0], positions: ['0:0:0'] }]);
  const row = { id: 'row', activityType: 'seedbed_sowing', bedId: '', plannedDate: '', title: '', notes: '' };
  await one('select * from public.save_garden_draft_activities($1,$2,$3,null,$4,$5)', [
    garden,
    draft.id,
    draft.version,
    id(),
    JSON.stringify([{ ...row, sowingBatchId: 'batch', sowingLines: seedbedLines }]),
  ]);

  await rename(garden, 'Salad bed');
  const anew = { ...source, bedName: 'Salad bed' };
  const planned = await one('select seedbed_lines, planned_snapshot from public.garden_activities where id=$1', [
    later.id,
  ]);
  assert.deepEqual(planned.seedbed_lines[0].sources, [anew]);
  assert.deepEqual(bedNames(planned.planned_snapshot), ['Salad bed']);
  const [{ changes }] = await many(
    "select changes from public.garden_seedbed_events where garden_id=$1 and kind='transplant'",
    [garden],
  );
  assert.deepEqual(changes[0].area, anew);
  const list = await one('select activities, version from public.garden_draft_activities where draft_id=$1', [
    draft.id,
  ]);
  assert.deepEqual([list.activities[0].sowingLines[0].sources, list.version], [[anew], 2]);
  await complete(later, '2026-03-06', [{ ...actual[0], actual: 1, positions: ['0:0:1'], seedbedCount: 0 }]);
});

test('the same request sent again answers what the first did', async () => {
  const garden = await createGarden();
  const seen = await latestRecord(garden);
  const request = id();
  const renamed = await rename(garden, 'Salad bed', { seen, request });
  assert.deepEqual(await rename(garden, 'Salad bed', { seen, request }), renamed);
  await rejectsWith(rename(garden, 'Another', { seen, request }), '22023');
  // The name it has already changes nothing.
  assert.equal((await rename(garden, 'Salad bed')).version, renamed.version);
});

test('a rename from an old page, of no bed, or with no name is refused', async () => {
  const garden = await createGarden();
  const seen = await latestRecord(garden);
  await record(await save(garden, named(bed.name, { xCm: 100 })), '2026-03-02');
  await rejectsWith(rename(garden, 'Salad bed', { seen }), '40001');
  await rejectsWith(rename(garden, 'Salad bed', { bedId: 'elsewhere' }), '22023');
  for (const name of [null, '', '   ', 'x'.repeat(101)]) await rejectsWith(rename(garden, name), '22023');
});

test('a member may rename a bed, and nobody else', async () => {
  const garden = await createGarden();
  await one('select public.share_garden($1,$2)', [garden, users[editor]]);
  const seen = await latestRecord(garden);
  try {
    await user(outsider);
    await rejectsWith(rename(garden, 'Salad bed', { seen }), '42501');
    await user(editor);
    assert.deepEqual(bedNames((await rename(garden, 'Salad bed', { seen })).scene), ['Salad bed']);
  } finally {
    await user(owner);
  }
});

test('a rename is not stopped by a day, a draft or planned work that a check added later would refuse', async () => {
  const garden = await createGarden();
  const draft = await save(garden, named(bed.name, { xCm: 100 }));
  const [move] = await schedule(draft, [
    { activityType: 'layout', plannedDate: '2026-03-03', title: 'Move', bedId: bed.id },
  ]);
  // Rows as an older version of the checks would have left them: stored with the checks off.
  await db.as(null);
  try {
    await db.query('set session_replication_role = replica');
    const unnamed = (table, column) =>
      db.query(`update public.${table} set ${column} = jsonb_set(${column}, '{name}', '""') where garden_id = $1`, [
        garden,
      ]);
    await unnamed('garden_records', 'scene');
    await unnamed('garden_drafts', 'document');
    await unnamed('garden_activities', 'planned_snapshot');
  } finally {
    await db.query('set session_replication_role = origin');
    await user(owner);
  }

  await rename(garden, 'Salad bed');
  assert.deepEqual(bedNames((await latestRecord(garden)).scene), ['Salad bed']);
  assert.deepEqual(bedNames((await draftNow(draft)).document), ['Salad bed']);
  const planned = await one('select planned_snapshot from public.garden_activities where id=$1', [move.id]);
  assert.deepEqual(bedNames(planned.planned_snapshot), ['Salad bed']);
});

test('a new name that is no name is refused even where nothing else changes', async () => {
  const garden = await createGarden();
  const draft = await save(garden, base);
  await rejectsWith(save(garden, named(' '.repeat(3)), draft.id, draft.version), '23514');
});

test('a scheduled activity and a closed draft still keep all but the names of their beds', async () => {
  const garden = await createGarden();
  const draft = await save(garden, named(bed.name, { xCm: 100 }));
  const [move] = await schedule(draft, [
    { activityType: 'layout', plannedDate: '2026-03-03', title: 'Move', bedId: bed.id },
  ]);
  await db.as(null);
  try {
    const set = (table, row, column, value) =>
      db.query(`update public.${table} set ${column}=$2 where id=$1`, [row.id, JSON.stringify(value)]);
    await rejectsWith(set('garden_activities', move, 'planned_snapshot', base), '22023');
    const [change] = move.activity_changes;
    const undone = [{ ...change, after: change.before }];
    await rejectsWith(set('garden_activities', move, 'activity_changes', undone), '22023');
    await db.query('update public.garden_drafts set closed_at=now() where id=$1', [draft.id]);
    await rejectsWith(set('garden_drafts', draft, 'document', base), 'P4524');
  } finally {
    await user(owner);
  }
});
