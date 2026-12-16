import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const seedbed = await loadModule('tests/unit/seedbed/seedbed-modules.ts', 'seedbed-rules');

after(cleanupModules);

const plant = { id: 'tomato', name: 'Tomato', typeVersion: 1 };
const link = { bedId: 'bed-a', areaId: 'area-a', cropKey: 'tomato', transplantOnly: true };

// Reference data in which the tomato's seedlings survive at `percent`.
const survivingAt = (percent) => ({
  plant_guidance: [{ plant_type_id: 'tomato', cultivar_id: null, seedbed_survival_percent: percent }],
});

const change = (values) => ({ plant, sown: 0, transplanted: 0, lost: 0, discarded: 0, ...values });

test('a seedbed link may not be repeated', () => {
  assert.equal(seedbed.validDraftSeedbed({ links: [link], manual: [] }), true);
  assert.equal(seedbed.validDraftSeedbed({ links: [link, { ...link }], manual: [] }), false);
});

test('five seedlings at 80 % survival need seven seeds', () => {
  assert.equal(seedbed.seedbedRecommendation(5, plant, survivingAt(80)).count, 7);
});

test('a crop whose seedlings were all transplanted is no longer in the seedbed', () => {
  const events = [
    { date: '2026-03-01', changes: [change({ sown: 6 })] },
    { date: '2026-03-20', changes: [change({ transplanted: 5, lost: 1 })] },
  ];
  assert.deepEqual(
    seedbed.remainingInSeedbed(events, '2026-03-10').map((group) => group.count),
    [6],
  );
  assert.deepEqual(seedbed.remainingInSeedbed(events, '2026-03-20'), []);
});

test('a negative actual count is not valid', () => {
  assert.equal(seedbed.validActual(-1), false);
  assert.equal(seedbed.validActual(0), true);
});

test('discarded seedlings leave the seedbed', () => {
  const events = [
    { date: '2026-03-01', changes: [change({ sown: 6 })] },
    { date: '2026-03-05', changes: [change({ discarded: 2 })] },
  ];
  assert.deepEqual(
    seedbed.remainingInSeedbed(events, '2026-03-05').map((group) => group.count),
    [4],
  );
});
