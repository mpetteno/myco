/*
 * Spent plants taken out of an area that keeps its crop, in the plan of a draft: the work is its
 * own, named after how many plants go, written with what they are, listed with the clearings and
 * scheduled as a removal; removed from the plan, the plants stand in the draft again.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { draftProposals } = await loadModule('src/domain/activities/draftProposals.ts', 'removal-proposals');
const { draftActivityFromProposal } = await loadModule('src/domain/activities/newDraftActivities.ts', 'removal-rows');

const { orderPlanActivities, orderWorkDone, removesPlants, takesPlantsOut } = await loadModule(
  'src/domain/activities/activityOrder.ts',
  'removal-order',
);

const { undoDraftActivityChanges } = await loadModule(
  'src/domain/activities/undoDraftActivityChanges.ts',
  'removal-undo',
);

const { validActivityChanges } = await loadModule('src/domain/activities/activityProposals.ts', 'removal-changes');
const { activityToSchedule } = await loadModule('src/domain/activities/planChecks.ts', 'removal-schedule');
const { plantingActivity } = await loadModule('src/domain/activities/draftActivityTiming.ts', 'removal-timing');
const { planItemTitle } = await loadModule('src/domain/activities/planReview.ts', 'removal-titles');

after(cleanupModules);

// One row of three plants; the first died and the second came to the end of its cycle.
const row = (values = {}) => patternArea('single', { id: 'a', widthCm: 50, lengthCm: 100, rowCount: 1, ...values });
const [first, second, third] = ['0:0:0', '0:0:1', '0:0:2'];
const marks = { [first]: 'dead', [second]: 'finished' };

const garden = (...areas) => ({
  id: 'garden',
  version: 4,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed: { links: [], manual: [] },
});

const base = garden(row({ spentPlantPositions: marks }));
const draft = garden(row({ removedPlantPositions: [first, second] }));
const { id: _id, name: _name, xCm: _x, yCm: _y, widthCm: _width, lengthCm: _length, mulch: _mulch, ...crop } = row();

const removal = (positions = [first, second], before = { ...crop, spentPlantPositions: marks }) => ({
  type: 'planting',
  bedId: bed.id,
  areaId: 'a',
  changes: [{ facet: 'plant-removal', bed: bed.id, area: 'a', before, after: crop, positions }],
});

const clearing = {
  type: 'planting',
  bedId: bed.id,
  areaId: 'a',
  changes: [{ facet: 'crop', bed: bed.id, area: 'a', before: crop, after: null }],
};

const review = (proposals, related = []) => ({
  base,
  baseId: 'record',
  baseVersion: 1,
  proposals,
  related,
  transplantReservations: [],
});

const language = {
  t: (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key),
  locale: 'en',
  display: { crop: (item) => item.name, area: (area) => `crop of ${area.id}`, material: ({ name }) => name },
};

const planned = (proposal = removal()) =>
  draftActivityFromProposal(
    proposal,
    { automatic: true },
    { source: { garden: draft, version: 4 }, review: review([proposal]) },
    language,
  );

test('plants taken out of an area that keeps its crop are work of their own, not a planting', () => {
  assert.deepEqual(draftProposals(draft, review([removal()])), [removal()]);
  assert.equal(removesPlants(removal()), true);
  assert.deepEqual([removesPlants(clearing), takesPlantsOut(clearing), takesPlantsOut(removal())], [false, true, true]);
  assert.equal(plantingActivity(removal()), undefined);
  assert.ok(validActivityChanges(removal().changes));
  // Planned, it is no longer proposed.
  const pending = { ...removal(), id: 'planned', status: 'planned', date: '2026-04-01', sourceVersion: 4 };
  assert.deepEqual(draftProposals(draft, review([removal()], [pending])), []);
});

test('it is named after how many plants go and the crop of its area', () => {
  const { activityType } = planned();
  // As the plan shows it: the saved title holds the mark of the area's number, which the plan puts in.
  const title = planItemTitle({ kind: 'draft', row: planned() }, { garden: draft, base });
  assert.equal(activityType, 'planting');
  assert.equal(title.replaceAll(/ \{[^}]*\}/g, ''), 'activity.removePlants · crop of a · editor.areaNumber');
  assert.match(title, /^activity\.removePlants \{"count":2\}/);
  assert.match(title, /editor\.areaNumber \{"number":"1"\}$/);
  assert.match(planned().title, /editor\.areaNumber \{"number":"\{#\}"\}$/, 'saved with the mark');
});

test('its work says how many plants go and which they are', () => {
  const [line] = planned().workItems.map(({ text }) => text);
  assert.match(line, /^work\.removeSpent /);
  assert.match(line, /"count":2/);
  assert.match(line, /editor\.deadPlants \{\\"count\\":1\} · editor\.finishedPlants \{\\"count\\":1\}/);
});

test('plants that go without a mark are only counted in its work', () => {
  const [plain] = planned(removal([third], crop)).workItems.map(({ text }) => text);
  assert.match(plain, /^work\.removePlants /);
  assert.match(plain, /"count":1/);
});

test('it is scheduled as a removal', () => {
  assert.equal(activityToSchedule(planned()).plantRemoval, true);
  assert.equal('plantRemoval' in activityToSchedule(planned(clearing)), false);
});

test('it is listed and done with the clearings', () => {
  const documents = { garden: draft, base };
  const layout = { type: 'layout', bedId: bed.id, areaId: 'a' };
  const transplant = { type: 'transplant', bedId: bed.id, areaId: 'a' };
  const listed = [transplant, layout, removal()];
  assert.deepEqual(
    orderPlanActivities(listed, (item) => item, documents).map((item) => listed.indexOf(item)),
    [0, 2, 1],
  );
  const done = [transplant, removal()];
  assert.deepEqual(
    orderWorkDone(done, (item) => item).map((item) => done.indexOf(item)),
    [1, 0],
  );
});

test('removed from the plan, the plants stand in the draft again, and the draft takes no marks', () => {
  const restored = undoDraftActivityChanges(draft, base, removal().changes);
  assert.deepEqual(restored.beds[0].areaPlan.areas, [row()]);
});

test('a whole clearing removed from the plan brings the recorded area back without its marks', () => {
  const cleared = garden({ ...row(), kind: 'unplanted', prepared: true, pattern: undefined, rowCount: undefined });
  const [area] = undoDraftActivityChanges(cleared, base, clearing.changes).beds[0].areaPlan.areas;
  assert.equal(area.kind, 'rows');
  assert.equal('spentPlantPositions' in area, false);
});
