import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { refreshedPlan } = await loadModule('src/features/planning/utils/refreshedPlan.ts', 'refreshed-plan');
after(cleanupModules);

const basil = { id: 'basil', name: 'Basil' };

const sowing = (seeds) => ({
  type: 'seedbed_sowing',
  seedbedPlan: [{ crop: basil, planned: seeds, buffer: seeds, sources: [] }],
});

// The seedbed section saved basil from 10 to 20 seeds: the review of the saved version proposes 20.
function savedSeeds(keepSowings) {
  const before = sowing(10);
  const garden = { id: 'garden', version: 2, beds: [], seedbed: { links: [], manual: [{ crop: basil, seeds: 20 }] } };
  const source = { draftId: 'draft', title: 'Spring', version: 2, garden };
  const row = {
    id: 'row',
    suggestion: before,
    activityType: 'seedbed_sowing',
    bedId: '',
    title: 'Sow basil',
    notes: '',
    plannedDate: '2027-03-01',
    seedbedPlan: before.seedbedPlan,
  };
  return {
    refresh: { source, keepSowings, removedKeys: new Set(), editedRows: [row] },
    next: { source, review: { proposals: [], related: [] }, proposals: [sowing(20)] },
    proposals: [before],
    initialRows: [{ ...row, plannedDate: '' }],
    seedbedChanges: new Map(),
    savedSeedbedLinks: new Map(),
    activityFocus: undefined,
    cached: [],
    newRow: (suggestion) => ({ ...row, id: 'fresh', suggestion, plannedDate: '', seedbedPlan: suggestion.seedbedPlan }),
  };
}

for (const keepSowings of [true, false]) {
  test(
    `a sowing whose seeds changed takes the saved version's lines (keepSowings ${keepSowings})`,
    { todo: "red: a refreshed row takes its proposal's new values (Stage 6)" },
    () => {
      const { rows, baseline } = refreshedPlan(savedSeeds(keepSowings));
      assert.deepEqual(
        rows.map((row) => row.seedbedPlan?.map((line) => line.planned)),
        [[20]],
      );
      assert.deepEqual(
        baseline.map((row) => row.seedbedPlan?.map((line) => line.planned)),
        [[20]],
      );
    },
  );
}
