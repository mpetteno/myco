/*
 * Work on several areas of a bed as one activity in the plan of a draft: the plants that go and the
 * ground a layout prepares. How it is put together, named, written, ordered and sent to the calendar.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { draftProposals } = await loadModule('src/domain/activities/draftProposals.ts', 'shared-proposals');
const { draftActivityFromProposal } = await loadModule('src/domain/activities/newDraftActivities.ts', 'shared-rows');
const { orderWorkDone } = await loadModule('src/domain/activities/activityOrder.ts', 'shared-order');
const { activityToSchedule } = await loadModule('src/domain/activities/planChecks.ts', 'shared-schedule');

const { sharedAreas, matchesActivityScope, activityKey } = await loadModule(
  'src/domain/activities/activityProposals.ts',
  'shared-scope',
);

const { areaNumbersAmong } = await loadModule('src/domain/layout/areaOrder.ts', 'shared-numbers');
const { planItemTitle } = await loadModule('src/domain/activities/planReview.ts', 'shared-titles');

after(cleanupModules);

const ids = ['a', 'b', 'c', 'd'];

// Four areas side by side, each a row of plants.
const planted = (id, values = {}) =>
  patternArea('single', { id, xCm: ids.indexOf(id) * 30, widthCm: 30, rowCount: 1, ...values });

const garden = (...areas) => ({
  id: 'garden',
  version: 4,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed: { links: [], manual: [] },
});

const base = garden(...ids.map((id) => planted(id)));

const plantsOut = (area, values = {}) => ({
  type: 'planting',
  bedId: bed.id,
  areaId: area,
  changes: [{ facet: 'crop', bed: bed.id, area, before: { kind: 'rows' }, after: null, ...values }],
});

const somePlantsOut = (area, positions) => ({
  type: 'planting',
  bedId: bed.id,
  areaId: area,
  changes: [
    { facet: 'plant-removal', bed: bed.id, area, before: { kind: 'rows' }, after: { kind: 'rows' }, positions },
  ],
});

const ground = (area, facet = 'area') => ({
  type: 'layout',
  bedId: bed.id,
  areaId: area,
  changes: [{ facet, bed: bed.id, area, before: null, after: { xCm: 0, yCm: 0, widthCm: 30, lengthCm: 200 } }],
});

const gone = { leaves: true };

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
  display: { crop: (crop) => crop.name, area: (area) => `crop of ${area.id}`, material: ({ name }) => name },
};

const row = (proposal, draft) =>
  draftActivityFromProposal(
    proposal,
    { automatic: true },
    { source: { garden: draft, version: 4 }, review: review([]) },
    language,
  );

const shape = ({ type, areaId, changes }) => [type, areaId, changes.map(({ area }) => area).join(' ')];

// The draft keeps the first three areas: the second is emptied, the third loses two plants, the last goes.
const draft = garden(planted('a'), planted('b'), planted('c'));
const removals = [plantsOut('b'), somePlantsOut('c', ['0:0:0', '0:0:1']), plantsOut('d', gone)];
const together = (proposals, related) => draftProposals(draft, review(proposals, related));
const words = (text) => text.replaceAll(/ \{.*\}/g, '');

test('the plants that go from the areas of a bed are one activity, and so is the ground a layout prepares area by area', () => {
  const sowing = {
    type: 'planting',
    bedId: bed.id,
    areaId: 'a',
    changes: [{ facet: 'crop', after: { kind: 'rows' } }],
  };
  const proposals = [ground('a'), ...removals, sowing, ground('b', 'prepare-area')];
  assert.deepEqual(together(proposals).map(shape), [
    ['layout', undefined, 'a b'],
    ['planting', undefined, 'b c d'],
    ['planting', 'a', ''],
  ]);
});

test('work on one area alone stays its own, as does the layout of a whole bed', () => {
  const whole = { type: 'layout', bedId: bed.id, changes: [{ facet: 'bed', bed: bed.id }, ...ground('a').changes] };
  assert.deepEqual(together([removals[0], whole]).map(shape), [
    ['planting', 'b', 'b'],
    ['layout', undefined, ' a'],
  ]);
  assert.deepEqual(sharedAreas(whole), []);
});

test('the areas of a shared activity go in the order of the drawing, one that goes by the place it had', () => {
  assert.deepEqual(together([removals[2], removals[1], removals[0]]).map(shape), [['planting', undefined, 'b c d']]);
});

test('areas whose work is already planned stay out of it', () => {
  const planned = { ...removals[1], id: 'planned', status: 'planned', date: '2026-04-01' };
  assert.deepEqual(together(removals, [planned]).map(shape), [['planting', undefined, 'b d']]);
  const [group] = together(removals);
  const one = { ...group, id: 'group', status: 'planned', date: '2026-04-01' };
  assert.deepEqual(together(removals, [one]), []);
  assert.deepEqual(together([...removals, plantsOut('a')], [one]).map(shape), [['planting', 'a', 'a']]);
});

test('it is named after what it does and the areas it is done on, by the numbers they have or had', () => {
  // As the plan shows it: the saved title holds the mark of the numbers, which the plan puts in.
  const title = (proposal, garden) => planItemTitle({ kind: 'draft', row: row(proposal, garden) }, { garden, base });
  const [group] = together(removals);
  assert.equal(title(group, draft), 'activity.clearCrop {"count":2} · editor.areaNumbers {"numbers":"2–4"}');
  assert.equal(row(group, draft).title, 'activity.clearCrop {"count":2} · editor.areaNumbers {"numbers":"{#}"}');
  const [some] = together([somePlantsOut('c', ['0:0:0']), somePlantsOut('a', ['0:0:0', '0:0:1'])]);
  assert.equal(title(some, draft), 'activity.removePlants {"count":3} · editor.areaNumbers {"numbers":"1, 3"}');
  // Plants are never said to go from a whole bed, and a layout names no area.
  const [all] = together(ids.map((id) => plantsOut(id)));
  assert.match(title(all, base), /editor\.areaNumbers \{"numbers":"1–4"\}$/);
  const [layout] = together([ground('a'), ground('b')]);
  assert.equal(words(row(layout, draft).title), 'activity.type.layout');
  // An area is numbered in the first bed that has it.
  assert.equal(areaNumbersAmong([['b'], ['a', 'b', 'c']], ['b', 'c']), '1, 3');
  assert.equal(areaNumbersAmong([['b'], ['a', 'b', 'c']], ['b', 'x']), undefined);
});

test('its work has a line for each area, which names what grows there', () => {
  const [group] = together(removals);
  const lines = row(group, draft).workItems;
  assert.deepEqual(
    lines.map(({ id, text }) => [id, words(text)]),
    [
      ['auto:clear-planting:b', 'work.clearPlanting'],
      ['auto:remove-plants:c', 'work.removePlants'],
      ['auto:clear-planting:d', 'work.clearPlantingGone'],
    ],
  );
  assert.match(lines[1].text, /crop of c/);
  assert.match(lines[1].text, /"count":2/);
  assert.match(lines[2].text, /number[^0-9]+4/);
  // The work of one area says where in its title, so its line keeps to the place.
  const [alone] = row(removals[0], draft).workItems;
  assert.equal(alone.id, 'auto:clear-planting');
  assert.doesNotMatch(alone.text, /crop of b/);
  // A layout says what is done to the ground of the bed.
  const [layout] = together([ground('a'), ground('b')]);
  assert.equal(row(layout, draft).workItems.length, 1);
});

test('the calendar takes it with its areas, and plants that go as such', () => {
  const [group] = together(removals);
  const sent = activityToSchedule(row(group, draft));
  assert.deepEqual([sent.areaIds, sent.plantRemoval, sent.areaId], [['b', 'c', 'd'], true, undefined]);
  const [layout] = together([ground('a'), ground('b')]);
  const laid = activityToSchedule(row(layout, draft));
  assert.deepEqual([laid.areaIds, 'plantRemoval' in laid], [['a', 'b'], false]);
  assert.equal(activityToSchedule(row(removals[1], draft)).plantRemoval, true);
  assert.equal('areaIds' in activityToSchedule(row(removals[1], draft)), false);
});

test('it is the same work as that of any of its areas, whatever the others', () => {
  const [group] = together(removals);
  const [fewer] = together(removals.slice(0, 2));
  assert.ok(matchesActivityScope(group, fewer));
  assert.ok(matchesActivityScope(group, removals[0]));
  assert.ok(!matchesActivityScope(group, plantsOut('a')));
  assert.notEqual(activityKey(group), activityKey(fewer));
});

test('plants that go with their area are done before the ground, those of areas that stay after it', () => {
  const [group] = together(removals);
  const [fewer] = together(removals.slice(0, 2));
  const layout = { type: 'layout', bedId: bed.id };
  const done = [layout, fewer, group];
  assert.deepEqual(
    orderWorkDone(done, (item) => item).map((item) => done.indexOf(item)),
    [2, 0, 1],
  );
});
