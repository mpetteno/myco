/*
 * Mulch taken off and plants taken out in the plan of a draft: how the work is grouped, named,
 * written and ordered, and what comes back to the draft when it is removed from the plan.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { draftProposals } = await loadModule('src/domain/activities/draftProposals.ts', 'clearing-proposals');

const { draftActivityFromProposal } = await loadModule('src/domain/activities/newDraftActivities.ts', 'clearing-rows');

const { orderPlanActivities, orderWorkDone } = await loadModule(
  'src/domain/activities/activityOrder.ts',
  'clearing-order',
);

const { undoDraftActivityChanges, replacingAreas } = await loadModule(
  'src/domain/activities/undoDraftActivityChanges.ts',
  'clearing-removal',
);

const { validActivityChanges } = await loadModule('src/domain/activities/activityProposals.ts', 'clearing-changes');
const { planItemTitle } = await loadModule('src/domain/activities/planReview.ts', 'clearing-titles');
const { withoutPlants } = await loadModule('src/domain/layout/areaPlan.ts', 'clearing-areas');

after(cleanupModules);

const straw = (area) => [{ id: `straw-${area}`, material: { id: 'straw', name: 'Straw', notes: '', version: 1 } }];
const ids = ['a', 'b', 'c'];

// Three areas side by side, planted and under straw.
const planted = (id, values = {}) =>
  patternArea('single', { id, xCm: ids.indexOf(id) * 30, widthCm: 30, rowCount: 1, mulch: straw(id), ...values });

const garden = (...areas) => ({
  id: 'garden',
  version: 4,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed: { links: [], manual: [] },
});

const base = garden(...ids.map((id) => planted(id)));
const noMulch = (id) => planted(id, { mulch: [] });

const mulchOff = (area, values = {}) => ({
  type: 'mulch',
  bedId: bed.id,
  areaId: area,
  changes: [{ facet: 'mulch', bed: bed.id, area, before: straw(area), after: [], ...values }],
});

const plantsOut = (area, values = {}) => ({
  type: 'planting',
  bedId: bed.id,
  areaId: area,
  changes: [{ facet: 'crop', bed: bed.id, area, before: { kind: 'rows' }, after: null, ...values }],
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

const row = (proposal, draft, reviewed = review([])) =>
  draftActivityFromProposal(
    proposal,
    { automatic: true },
    { source: { garden: draft, version: 4 }, review: reviewed },
    language,
  );

const areasOf = (document) => document.beds[0].areaPlan.areas.map(({ id }) => id);

test('the areas of a bed that lose their mulch are one activity, those that go apart from those that stay', () => {
  const draft = garden(noMulch('a'), noMulch('b'));
  const proposals = [mulchOff('a'), mulchOff('b'), mulchOff('c', gone), plantsOut('c', gone)];
  assert.deepEqual(
    draftProposals(draft, review(proposals)).map(({ type, areaId, changes }) => [
      type,
      areaId,
      changes.map(({ area }) => area).join(' '),
    ]),
    [
      ['mulch', undefined, 'a b'],
      ['mulch', 'c', 'c'],
      ['planting', 'c', 'c'],
    ],
  );
});

test('clearings are named after what they do and the crop that stood there, by the number the area had', () => {
  const draft = garden(planted('a'), noMulch('b'));
  // As the plan shows it: the saved title holds the mark of the number, which the plan puts in.
  const shown = (proposal) => planItemTitle({ kind: 'draft', row: row(proposal, draft) }, { garden: draft, base });
  const title = (proposal) => shown(proposal).replaceAll(/ \{[^}]*\}/g, '');
  assert.equal(title(mulchOff('b')), 'activity.clearMulch · crop of b · editor.areaNumber');
  assert.equal(title(mulchOff('c', gone)), 'activity.clearMulch · crop of c · editor.areaNumber');
  assert.equal(title(plantsOut('c', gone)), 'activity.clearCrop · crop of c · editor.areaNumber');
  assert.match(shown(plantsOut('c', gone)), /"number":"3"/);
  assert.match(row(plantsOut('c', gone), draft).title, /"number":"\{#\}"/, 'saved with the mark');
});

// The lines of work a clearing is saved with, in a draft that keeps area a, cleared area b and lost area c.
const work = (proposal) => row(proposal, garden(planted('a'), noMulch('b'))).workItems.map(({ text }) => text);

test('the work of a clearing names its area, that of a mulch its materials too', () => {
  const [kept] = work(mulchOff('b'));
  assert.match(kept, /^work\.clearMulch /);
  assert.match(kept, /"materials":"Straw"/);
  assert.match(work(plantsOut('b'))[0], /^work\.clearPlanting /);
});

test('the work of a clearing whose area goes says it by the number the area had', () => {
  assert.match(work(mulchOff('c', gone))[0], /^work\.clearMulchGone /);
  assert.match(work(plantsOut('c', gone))[0], /^work\.clearPlantingGone /);
});

test('clearings lead the preparation of a bed in the plan, the mulch before the plants', () => {
  const documents = { garden: garden(planted('a'), noMulch('b')), base };
  const layout = { type: 'layout', bedId: bed.id, areaId: 'a' };
  const transplant = { type: 'transplant', bedId: bed.id, areaId: 'a' };
  const mulch = { type: 'mulch', bedId: bed.id, areaId: 'a' };
  const listed = [mulch, layout, plantsOut('c', gone), mulchOff('c', gone), mulchOff('b'), transplant];
  assert.deepEqual(
    orderPlanActivities(listed, (item) => item, documents).map((item) => listed.indexOf(item)),
    [5, 4, 3, 2, 1, 0],
  );
});

test('recorded together, what leaves with its area is done before the ground is laid out, other clearings after', () => {
  const layout = { type: 'layout', bedId: bed.id };
  const planting = { type: 'planting', bedId: bed.id, areaId: 'a' };
  const done = [planting, mulchOff('b'), layout, plantsOut('c', gone), mulchOff('c', gone)];
  assert.deepEqual(
    orderWorkDone(done, (item) => item).map((item) => done.indexOf(item)),
    [3, 4, 2, 1, 0],
  );
});

test('a clearing removed from the plan brings the recorded area back, and what took its place makes room', () => {
  const added = planted('n', { xCm: 60, mulch: [] });
  const wider = planted('b', { widthCm: 40 });
  const draft = garden(planted('a'), wider, { ...added, xCm: 70, widthCm: 20 });
  const [change] = plantsOut('c', gone).changes;
  assert.deepEqual(replacingAreas(draft, base, [change]), [{ bedId: bed.id, areaId: 'n' }]);
  const restored = undoDraftActivityChanges(draft, base, [change]);
  assert.deepEqual(restored.beds[0].areaPlan.areas, base.beds[0].areaPlan.areas);
});

test('a clearing of an area that stays, removed from the plan, only gives the area its plants back', () => {
  const cleared = garden(planted('a'), withoutPlants(planted('b')), planted('c'));
  assert.deepEqual(replacingAreas(cleared, base, plantsOut('b').changes), []);
  assert.deepEqual(areasOf(undoDraftActivityChanges(cleared, base, plantsOut('b').changes)), ids);
  assert.equal(undoDraftActivityChanges(cleared, base, plantsOut('b').changes).beds[0].areaPlan.areas[1].kind, 'rows');
});

test('bare ground keeps the place, the name and the mulch of its area', () => {
  const area = planted('a', { name: 'Lettuces', mulchByLayer: true });
  assert.deepEqual(withoutPlants(area), {
    id: 'a',
    name: 'Lettuces',
    xCm: 0,
    yCm: 0,
    widthCm: 30,
    lengthCm: 200,
    mulch: straw('a'),
    mulchByLayer: true,
    kind: 'unplanted',
    purpose: 'crop',
    prepared: true,
  });
});

test('a change may say that its area leaves, never that it does not', () => {
  assert.ok(validActivityChanges(plantsOut('c', gone).changes));
  assert.ok(!validActivityChanges(plantsOut('c', { leaves: false }).changes));
});
