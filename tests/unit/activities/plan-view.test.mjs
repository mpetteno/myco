import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { planView } = await loadModule('src/domain/activities/planView.ts', 'plan-view');
const { withCurrentWork } = await loadModule('src/domain/activities/newDraftActivities.ts', 'plan-view-rows');
const { planItemTitle } = await loadModule('src/domain/activities/planReview.ts', 'plan-view-titles');
after(cleanupModules);

const garden = { id: 'garden', version: 3, name: 'Garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] };
const review = { base: { beds: [] }, related: [], transplantReservations: [], proposals: [], recorded: false };
const source = { draftId: 'draft', version: 3, title: 'Spring', garden };

const row = (id, details = {}) => ({
  id,
  activityType: 'other',
  bedId: '',
  title: id,
  notes: '',
  plannedDate: '',
  ...details,
});

const view = (details = {}) =>
  planView({
    source,
    review,
    proposals: [],
    garden,
    seedbedChanges: new Map(),
    rows: [],
    references: { data: null, loaded: false },
    transplantOptions: [],
    today: '2026-04-01',
    language: { t: (key) => key, locale: 'en', display: { crop: (crop) => crop.name } },
    ...details,
  });

test('a row of other work, dated or not, is in the list, on the calendar and among the rows ready to schedule', () => {
  const plan = view({ rows: [row('dated', { plannedDate: '2026-04-10' }), row('undated')] });
  assert.deepEqual(
    plan.scheduleRows.map((item) => item.id),
    ['dated', 'undated'],
  );
  assert.deepEqual(
    plan.groups.map((group) => group.id),
    ['dated', 'undated'],
  );
  assert.deepEqual(
    plan.calendar.map(({ item }) => item.id),
    ['dated', 'undated'],
  );
});

test('a green manure sowing shows its cut beside it, in the list and on the calendar', () => {
  const sowing = row('sowing', {
    activityType: 'planting',
    plannedDate: '2026-04-10',
    greenManureDraft: { profile: 'autumn', cutDate: '2026-09-01', nextCropDate: '2026-10-01', cutDetails: {} },
  });
  const plan = view({ rows: [sowing] });
  assert.deepEqual(
    plan.rowsWithCuts.map((item) => item.id),
    ['sowing', 'sowing-cut'],
  );
  assert.deepEqual(
    plan.groups.map((group) => group.id),
    ['sowing', 'sowing-cut'],
  );
  assert.deepEqual(
    plan.calendar.map(({ item }) => item.id),
    ['sowing', 'sowing-cut'],
  );
  assert.equal(plan.sowingDateForCut('sowing'), '2026-04-10');
});

test('work of an area is titled with the number the area has in the draft', () => {
  const [first, second] = [patternArea('single', { id: 'first' }), patternArea('single', { id: 'second', xCm: 100 })];
  const bed = { id: 'bed', name: 'Bed', xCm: 0, yCm: 0, widthCm: 250, lengthCm: 150 };
  const drawn = { ...garden, beds: [{ ...bed, areaPlan: patternPlan(first, second) }] };
  // Saved, a title holds the mark of the number, and the work the number its area had where it was numbered.
  const done = (areaId, title, areaNumbers) => ({
    id: title,
    type: 'transplant',
    status: 'completed',
    bedId: 'bed',
    areaId,
    title,
    areaNumbers,
    date: '2026-04-01',
    sourceVersion: 3,
  });
  const related = [
    done('second', 'Transplant · Leek · Area {#} · turn 1 of 3', '1'),
    done('gone', 'Transplant · Onion · Area {#}', '7'),
    done(undefined, 'Tidy up near Area 5'),
  ];
  const plan = view({ garden: drawn, review: { ...review, related } });
  const documents = { garden: drawn, base: review.base };
  assert.deepEqual(plan.calendar.map(({ item }) => planItemTitle(item, documents)).sort(), [
    'Tidy up near Area 5',
    'Transplant · Leek · Area 2 · turn 1 of 3',
    'Transplant · Onion · Area 7',
  ]);
});

// A transplant saved with this title on the second area of a bed, once its work is written again as the plan has it.
const written = { title: 'Transplant · Leek · Area {#}', workItems: [] };

const writtenAgain = (title) =>
  withCurrentWork(row('row', { activityType: 'transplant', bedId: 'bed', areaId: 'second', title }), written);

test('a saved row keeps its title when its work is written again', () => {
  const titleOf = (title) => writtenAgain(title).title;
  assert.equal(titleOf('Transplant · Leek · Area {#}'), 'Transplant · Leek · Area {#}');
  assert.equal(titleOf('My leeks, Area 8'), 'My leeks, Area 8', 'what a person typed is theirs, numbers and all');
  assert.equal(titleOf('My leeks'), 'My leeks');
  const same = row('row', { title: 'My leeks', workItems: [] });
  assert.equal(withCurrentWork(same, written), same);
});

test('a saved row shows the number its area has now where its title holds the mark', () => {
  const [first, second] = [patternArea('single', { id: 'first' }), patternArea('single', { id: 'second', xCm: 100 })];
  const bed = {
    id: 'bed',
    name: 'Bed',
    xCm: 0,
    yCm: 0,
    widthCm: 250,
    lengthCm: 150,
    areaPlan: patternPlan(first, second),
  };
  const documents = { garden: { ...garden, beds: [bed] }, base: review.base };
  const shown = (title) => planItemTitle({ kind: 'draft', row: writtenAgain(title) }, documents);
  assert.equal(shown('Transplant · Leek · Area {#}'), 'Transplant · Leek · Area 2');
  assert.equal(shown('My leeks, Area {#}'), 'My leeks, Area 2');
});
