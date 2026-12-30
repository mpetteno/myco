/*
 * A mulch laid a layer at a time: each layer is an activity of its own, laid from the ground up on
 * its day, and the garden has the layers laid so far.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, users } from '../../support/fixtures/activities.mjs';
import { clearedGround } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, own, draft;
const { one, user, save, createGarden, latestRecord, review } = activityCalls(() => db);

const many = async (sql, args) => (await db.query(sql, args)).rows;

const layer = (name, areaId) => ({ id: `${name}-${areaId}`, material: { id: name, name, notes: '', version: 1 } });
const stack = (areaId, ...names) => names.map((name) => layer(name, areaId));

const area = (areaId, xCm, values = {}) => ({
  ...patternArea('single', { id: areaId, xCm, widthCm: 50, lengthCm: 50, rowCount: 1 }),
  ...values,
});

const garden = (...areas) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }] });

const layered = (areaId, xCm, ...names) => area(areaId, xCm, { mulch: stack(areaId, ...names), mulchByLayer: true });

const row = (mulchLayer, values = {}) => ({
  activityType: 'mulch',
  plannedDate: '2026-03-03',
  title: `Layer ${mulchLayer}`,
  bedId: bed.id,
  areaIds: ['a', 'b'],
  mulchLayer,
  ...values,
});

const schedule = async (rows, plan = draft) => {
  const info = await review(plan);
  const { garden_id: gardenId, id: draftId, version } = plan;
  return many("select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)", [
    gardenId,
    draftId,
    version,
    info.baseId,
    info.baseVersion,
    id(),
    JSON.stringify(rows),
  ]);
};

const complete = async ({ garden_id: gardenId, id: activityId, version }, date) =>
  (
    await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true) as result", [
      gardenId,
      activityId,
      version,
      id(),
      date,
    ])
  ).result.activity;

const undo = ({ garden_id: gardenId, id: activityId, version }) =>
  db.query('select public.undo_garden_activity($1,$2,$3,$4)', [gardenId, activityId, version, id()]);

const mulchOf = ({ scene }) =>
  scene.beds[0].areaPlan.areas.map(({ mulch }) => mulch.map(({ material }) => material.id).join(' '));

const recordedOn = (date) =>
  one(
    `select scene from public.garden_records where garden_id = $1 and deleted_at is null and record_date <= $2
     order by record_date desc, record_order desc limit 1`,
    [own, date],
  );

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

beforeEach(async () => {
  own = await createGarden(garden(clearedGround(area('a', 0)), clearedGround(area('b', 60))));
  draft = await save(own, garden(layered('a', 0, 'straw', 'leaves'), layered('b', 60, 'straw', 'leaves')));
});

after(() => db.close());

test('two layers are planned together and laid on their days, in all their areas', async () => {
  const [straw, leaves] = await schedule([row(1), row(2, { plannedDate: '2026-03-20' })]);
  assert.deepEqual(
    [straw, leaves].map(({ activity_changes: changes }) =>
      changes.map((change) => [change.area, change.before.length, change.after.length, change.layer]),
    ),
    [
      ['a', 'b'].map((name) => [name, 0, 1, { number: 1, of: 2 }]),
      ['a', 'b'].map((name) => [name, 1, 2, { number: 2, of: 2 }]),
    ],
  );
  await rejectsWith(complete(leaves, '2026-03-20'), 'P4528');
  await complete(straw, '2026-03-04');
  assert.deepEqual(mulchOf(await latestRecord(own)), ['straw', 'straw']);
  // The leaves did not lie there the day before the straw either.
  await rejectsWith(complete(leaves, '2026-03-02'), 'P4528');
  await complete(leaves, '2026-03-20');
  assert.deepEqual(mulchOf(await latestRecord(own)), ['straw leaves', 'straw leaves']);
  assert.deepEqual(mulchOf(await recordedOn('2026-03-10')), ['straw', 'straw']);
  const { proposals } = await review(draft);
  assert.deepEqual(
    proposals.filter(({ type }) => type === 'mulch'),
    [],
  );
});

test('a layer is planned once, and neither with the whole mulch nor when it is not one of those to lay', async () => {
  await schedule([row(1)]);
  const { mulchLayer: _layer, ...whole } = row(1);
  await rejectsWith(schedule([row(1)]), 'P4513');
  await rejectsWith(schedule([whole]), 'P4513');
  await rejectsWith(schedule([row(3)]), '22023');
  await rejectsWith(schedule([row(0)]), '22023');
  await rejectsWith(schedule([row(2, { activityType: 'planting' })]), '22023');
  await rejectsWith(schedule([row(2, { areaIds: undefined })]), '22023');
  await schedule([row(2, { areaIds: undefined, areaId: 'a' })]);
});

test('a layer planned over one the draft has changed since is refused', async () => {
  await schedule([row(1)]);
  const changed = await save(
    own,
    garden(layered('a', 0, 'bark', 'leaves'), layered('b', 60, 'bark', 'leaves')),
    draft.id,
    draft.version,
  );
  await rejectsWith(schedule([row(2)], changed), 'P4513');
});

test('a layer laid stays when the next is undone, and is undone only after it', async () => {
  const [straw, leaves] = await schedule([row(1), row(2)]);
  const below = await complete(straw, '2026-03-04');
  const above = await complete(leaves, '2026-03-05');
  await rejectsWith(undo(below), 'P4527');
  await undo(above);
  assert.deepEqual(mulchOf(await latestRecord(own)), ['straw', 'straw']);
  await undo(below);
  assert.deepEqual(mulchOf(await latestRecord(own)), ['', '']);
});

test('only the layers still to lay are asked for, and the first takes the place of another mulch', async () => {
  const [straw] = await schedule([row(1)]);
  await complete(straw, '2026-03-04');
  await rejectsWith(schedule([row(1)]), '22023');
  // The leaves stay to do, and bark takes the place of the straw.
  const other = await save(own, garden(layered('a', 0, 'bark', 'leaves'), layered('b', 60, 'straw', 'leaves')));
  const [bark, onBark, onStraw] = await schedule(
    [
      row(1, { areaIds: undefined, areaId: 'a' }),
      row(2, { areaIds: undefined, areaId: 'a' }),
      row(2, { areaIds: undefined, areaId: 'b' }),
    ],
    other,
  );
  for (const activity of [bark, onBark, onStraw]) await complete(activity, '2026-03-20');
  assert.deepEqual(mulchOf(await latestRecord(own)), ['bark leaves', 'straw leaves']);
});

test('a record says nothing of how its mulch is laid, and a draft only that it is by layer', async () => {
  const planned = await save(own, garden(layered('a', 0, 'straw', 'leaves')));
  assert.equal(planned.document.beds[0].areaPlan.areas[0].mulchByLayer, true);
  const recorded = await latestRecord(await createGarden(garden(layered('a', 0, 'straw', 'leaves'))));
  assert.equal(recorded.scene.beds[0].areaPlan.areas[0].mulchByLayer, undefined);
  await rejectsWith(save(own, garden({ ...layered('a', 0, 'straw'), mulchByLayer: false })), '23514');
});

test('the layers planned and laid come back with an exported garden, and no other than those of their plan', async () => {
  const [straw] = await schedule([row(1), row(2, { plannedDate: '2026-03-20' })]);
  await complete(straw, '2026-03-04');
  const { data } = await one('select public.export_garden($1) as data', [own]);
  const { id: copy } = await one('select (public.import_garden($1,$2,$3)).id', [id(), 'UTC', data]);
  const layers = async (gardenId) =>
    (
      await many('select activity_changes from public.garden_activities where garden_id = $1 order by planned_date', [
        gardenId,
      ])
    ).map(({ activity_changes: changes }) => changes);
  assert.deepEqual(await layers(copy), await layers(own));
  const [, leaves] = data.activities;
  leaves.activity_changes[0].layer.number = 1;
  await rejectsWith(one('select public.import_garden($1,$2,$3)', [id(), 'UTC', data]), '23514');
});
