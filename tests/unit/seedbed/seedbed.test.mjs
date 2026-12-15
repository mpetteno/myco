import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const seedbed = await loadModule('tests/unit/seedbed/seedbed-modules.ts', 'seedbed-rules');

after(cleanupModules);

const plant = { id: 'tomato', name: 'Tomato', typeVersion: 1 };
const link = { bedId: 'bed-a', areaId: 'area-a', cropKey: 'tomato' };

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

test('without a typed count, a destination is sown for its plants at the survival rate', () => {
  const source = { ...link, bedName: 'Bed', areaNumber: 1, count: 5 };
  assert.deepEqual(seedbed.bufferedSowingSources(plant, [source], new Map(), survivingAt(80)), [
    { ...source, transplantTarget: 5, count: 7 },
  ]);
});

test('a destination already sown for its plants is not padded a second time', () => {
  const buffered = { ...link, bedName: 'Bed', areaNumber: 1, transplantTarget: 5, count: 7 };
  assert.deepEqual(seedbed.bufferedSowingSources(plant, [buffered], new Map(), survivingAt(80)), [buffered]);
});

test('a sowing plan sows the spare seeds and the seeds of every destination', () => {
  const sources = [
    { ...link, count: 5 },
    { ...link, areaId: 'area-b', count: 4 },
  ];
  const [line] = seedbed.bufferedSowingPlan([{ plant, planned: 0, buffer: 3, sources }], new Map(), survivingAt(80));
  assert.equal(line.planned, 3 + 7 + 5);
});

test('a typed seed count wins over the count the plan wants', () => {
  const source = { ...link, bedName: 'Bed', areaNumber: 1, count: 12 };
  const links = new Map([[JSON.stringify(['bed-a', 'area-a', 'tomato']), { ...link, sowCount: 12 }]]);
  assert.deepEqual(seedbed.bufferedSowingSources(plant, [source], links, survivingAt(50)), [source]);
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

test('a crop transplanted from elsewhere needs no sowing in this seedbed', () => {
  const tomato = { ...snapshot, id: 'tomato', name: 'Tomato' };
  const area = patternArea('single', { id: 'area-a', pattern: { kind: 'single', plant: tomato, plantSpacingCm: 30 } });
  const beds = [{ ...bed, areaPlan: patternPlan(area) }];
  const linked = { links: [{ ...link, bedId: bed.id }], manual: [] };
  const elsewhere = { links: [{ ...link, bedId: bed.id, transplantOnly: true }], manual: [] };
  assert.equal(seedbed.summarizeSeedbed(beds, linked).length, 1);
  assert.deepEqual(seedbed.summarizeSeedbed(beds, elsewhere), []);
  assert.equal(seedbed.summarizeSeedbed(beds, elsewhere, 'linked').length, 1);
});
