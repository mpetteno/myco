/*
 * What an inspection of Actual state is: a planned seedbed sowing is told apart by one rule,
 * which the page's focus, the preview and the calendar's card read.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { inspectionDocument, plannedSowing } = await loadModule(
  'src/features/actual-state/utils/gardenInspection.ts',
  'garden-inspection',
);

after(cleanupModules);

const garden = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [] };

const activity = (values = {}) => ({
  id: 'activity',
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

test('a planned seedbed sowing is the sowing of its inspection, and has no garden to draw', () => {
  const sowing = activity();
  const inspection = { kind: 'planned', date: '2026-04-02', activity: sowing };
  assert.equal(plannedSowing(inspection), sowing);
  assert.equal(inspectionDocument(inspection), undefined);
});

test('other planned work, a record and the seedbed work done are no planned sowing', () => {
  const transplant = activity({ activityType: 'transplant' });
  assert.equal(plannedSowing({ kind: 'planned', date: '2026-04-02', activity: transplant }), undefined);
  assert.equal(inspectionDocument({ kind: 'planned', date: '2026-04-02', activity: transplant }), garden);
  assert.equal(plannedSowing({ kind: 'seedbed', date: '2026-04-02', activity: activity() }), undefined);
  const record = { id: 'record', gardenId: 'garden', date: '2026-03-01', version: 1, scene: garden };
  assert.equal(plannedSowing({ kind: 'recorded', date: '2026-03-01', record, activity: activity() }), undefined);
  assert.equal(plannedSowing({ kind: 'empty', date: '2026-03-01' }), undefined);
});
