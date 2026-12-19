import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

// Red until Part 6m writes the module: it loads inside the tests, so the file still runs.
const planModule = () => loadModule('src/domain/activities/planView.ts', 'plan-view');
const { activityKey } = await loadModule('src/domain/activities/draftActivityPlan.ts', 'plan-view-keys');
after(cleanupModules);

const garden = { id: 'garden', version: 3, name: 'Garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] };
const review = { base: { beds: [] }, related: [], transplantReservations: [], proposals: [], recorded: false };
const source = { draftId: 'draft', version: 3, title: 'Spring', garden };

const proposal = (bedId) => ({ type: 'other', bedId, changes: [] });

const row = (id, details = {}) => ({
  id,
  activityType: 'other',
  bedId: '',
  title: id,
  notes: '',
  plannedDate: '',
  ...details,
});

const view = async (details = {}) =>
  (await planModule()).planView({
    source,
    review,
    proposals: [],
    garden,
    seedbedChanges: new Map(),
    rows: [],
    removed: [],
    removedStoredKeys: new Set(),
    references: { data: null, loaded: false },
    transplantOptions: [],
    today: '2026-04-01',
    language: { t: (key) => key, locale: 'en', display: { plant: (plant) => plant.name } },
    ...details,
  });

test(
  'without a focus every row is shown, and a dated one is ready for the calendar',
  { todo: 'red: one call builds the planner view (Stage 6)' },
  async () => {
    const plan = await view({ rows: [row('dated', { plannedDate: '2026-04-10' }), row('undated')] });
    assert.deepEqual(plan.hiddenRows, []);
    assert.deepEqual([...plan.visibleIds], ['dated', 'undated']);
    assert.deepEqual(
      plan.scheduleRows.map((item) => item.id),
      ['dated', 'undated'],
    );
    assert.deepEqual(
      plan.shownGroups.map((group) => group.id),
      ['dated', 'undated'],
    );
    assert.deepEqual(
      plan.calendar.map(({ item }) => item.id),
      ['dated', 'undated'],
    );
  },
);

test(
  'with a focus, the other activities are hidden rows that still count, and an edited one is not doubled',
  { todo: 'red: one call builds the planner view (Stage 6)' },
  async () => {
    const [focused, other, edited] = [proposal('bed-a'), proposal('bed-b'), proposal('bed-c')];
    const defaults = new Map([
      [activityKey(other), row('other', { suggestion: other, bedId: 'bed-b' })],
      [activityKey(edited), row('edited-default', { suggestion: edited, bedId: 'bed-c' })],
    ]);
    const plan = await view({
      proposals: [focused, other, edited],
      rows: [row('focused', { suggestion: focused, bedId: 'bed-a' }), row('edited', { suggestion: edited })],
      focus: { activity: activityKey(focused), defaults, stored: [] },
    });
    assert.deepEqual(
      plan.hiddenRows.map((item) => item.id),
      ['other'],
    );
    assert.deepEqual([...plan.visibleIds], ['focused', 'edited']);
    assert.deepEqual(
      plan.baseRows.map((item) => item.id),
      ['focused', 'edited', 'other'],
    );
    assert.deepEqual(
      plan.groups.map((group) => group.id),
      ['focused', 'edited', 'other'],
      'the counts read every group',
    );
    assert.deepEqual(
      plan.shownGroups.map((group) => group.id),
      ['focused', 'edited'],
    );
  },
);

test(
  'a green manure sowing shows its cut beside it, in the list and on the calendar',
  { todo: 'red: one call builds the planner view (Stage 6)' },
  async () => {
    const sowing = row('sowing', {
      activityType: 'planting',
      plannedDate: '2026-04-10',
      greenManureDraft: { profile: 'autumn', cutDate: '2026-09-01', nextCropDate: '2026-10-01', cutDetails: {} },
    });
    const plan = await view({ rows: [sowing] });
    assert.deepEqual(
      plan.visibleRows.map((item) => item.id),
      ['sowing', 'sowing-cut'],
    );
    assert.deepEqual(
      plan.calendar.map(({ item }) => item.id),
      ['sowing', 'sowing-cut'],
    );
    assert.equal(plan.sowingDateForCut('sowing'), '2026-04-10');
  },
);
