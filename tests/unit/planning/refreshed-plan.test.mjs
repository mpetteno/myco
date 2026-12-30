import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { refreshedPlan } = await loadModule('src/features/planning/utils/refreshedPlan.ts', 'refreshed-plan');
after(cleanupModules);

const basil = { id: 'basil', name: 'Basil' };

const sowing = (seeds) => ({
  type: 'seedbed_sowing',
  seedbedLines: [{ crop: basil, planned: seeds, buffer: seeds, sources: [] }],
});

// The seedbed section saved basil from 10 to 20 seeds: the review of the saved version proposes 20.
function savedSeeds(keepSowings) {
  const before = sowing(10);
  const garden = { id: 'garden', version: 2, beds: [], seedbed: { links: [], manual: [{ crop: basil, seeds: 20 }] } };
  const source = { draftId: 'draft', title: 'Spring', version: 2, garden };
  const row = {
    id: 'row',
    proposal: before,
    activityType: 'seedbed_sowing',
    bedId: '',
    title: 'Sow basil',
    notes: '',
    plannedDate: '2027-03-01',
    seedbedLines: before.seedbedLines,
  };
  return {
    refresh: { source, keepSowings, removedKeys: new Set(), editedRows: [row] },
    next: { source, review: { proposals: [], related: [] }, proposals: [sowing(20)] },
    proposals: [before],
    savedRows: [{ ...row, plannedDate: '' }],
    seedbedChanges: new Map(),
    savedSeedbedLinks: new Map(),
    cached: [],
    newRow: (proposal) => ({
      ...row,
      id: 'fresh',
      proposal,
      plannedDate: '',
      seedbedLines: proposal.seedbedLines,
    }),
  };
}

for (const keepSowings of [true, false]) {
  test(`a sowing whose seeds changed takes the saved version's lines (keepSowings ${keepSowings})`, () => {
    const { rows, baseline } = refreshedPlan(savedSeeds(keepSowings));
    assert.deepEqual(
      rows.map((row) => row.seedbedLines?.map((line) => line.planned)),
      [[20]],
    );
    assert.deepEqual(
      baseline.map((row) => row.seedbedLines?.map((line) => line.planned)),
      [[20]],
    );
  });
}

test('a proposal that asks for the same, with its fields in another order, leaves its row as it was', () => {
  const inputs = savedSeeds(true);
  const [before] = inputs.proposals;
  const [{ crop, planned, buffer, sources }] = before.seedbedLines;
  const reordered = {
    seedbedLines: [{ sources, buffer, planned, crop: { name: crop.name, id: crop.id } }],
    type: before.type,
  };
  const { rows } = refreshedPlan({ ...inputs, next: { ...inputs.next, proposals: [reordered] } });
  assert.equal(rows[0].proposal, before, 'the row keeps the proposal it had');
  assert.equal(rows[0].seedbedLines, before.seedbedLines);
});
