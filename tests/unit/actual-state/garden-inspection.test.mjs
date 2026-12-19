/*
 * What an inspection of Actual state is: a planned seedbed sowing is told apart by one rule,
 * which the page's focus, the preview and the calendar's card read.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const todo = { todo: 'red: a planned seedbed sowing is told apart by one rule (Stage 6)' };

// Until the rule exists, the tests below are todo and fail on its absence.
const { inspectionDocument, plannedSowing } = await loadModule(
  'src/features/actual-state/utils/gardenInspection.ts',
  'garden-inspection',
).catch(() => ({}));

after(cleanupModules);

const garden = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [] };

const task = (values = {}) => ({
  id: 'task',
  gardenId: 'garden',
  activityType: 'seedbed_sowing',
  plannedDate: '2026-04-02',
  title: 'Sow the leeks',
  notes: '',
  status: 'planned',
  version: 1,
  plannedSnapshot: garden,
  ...values,
});

test('a planned seedbed sowing is the sowing of its inspection, and has no garden to draw', todo, () => {
  const sowing = task();
  const inspection = { kind: 'planned', date: '2026-04-02', task: sowing };
  assert.equal(plannedSowing(inspection), sowing);
  assert.equal(inspectionDocument(inspection), undefined);
});

test('other planned work, a record and the seedbed work done are no planned sowing', todo, () => {
  const transplant = task({ activityType: 'transplant' });
  assert.equal(plannedSowing({ kind: 'planned', date: '2026-04-02', task: transplant }), undefined);
  assert.equal(inspectionDocument({ kind: 'planned', date: '2026-04-02', task: transplant }), garden);
  assert.equal(plannedSowing({ kind: 'seedbed', date: '2026-04-02', task: task() }), undefined);
  const event = { id: 'event', gardenId: 'garden', date: '2026-03-01', eventVersion: 1, document: garden };
  assert.equal(plannedSowing({ kind: 'recorded', date: '2026-03-01', event, task: task() }), undefined);
  assert.equal(plannedSowing({ kind: 'empty', date: '2026-03-01' }), undefined);
});
