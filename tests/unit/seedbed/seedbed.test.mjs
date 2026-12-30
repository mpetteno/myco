import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const seedbed = await loadModule('tests/unit/seedbed/seedbed-modules.ts', 'seedbed-rules');

// Read before the first test: a module awaited between tests is still being built when those above it end.
const { cropMethod, leavesNoTransplant } = await loadModule('src/domain/seedbed/cropMethods.ts', 'crop-methods');

after(cleanupModules);

const crop = { id: 'tomato', name: 'Tomato', typeVersion: 1 };
const link = { bedId: 'bed-a', areaId: 'area-a', cropKey: 'tomato', transplantOnly: true };

// Reference data in which the tomato's seedlings survive at `percent`.
const survivingAt = (percent) => ({
  plant_guidance: [{ crop_id: 'tomato', cultivar_id: null, seedbed_survival_percent: percent }],
});

const change = (values) => ({ crop, sown: 0, transplanted: 0, lost: 0, discarded: 0, ...values });

test('the links are found by their bed, area and crop, and a garden with no seedbed has none', () => {
  const lettuce = { ...link, cropKey: 'lettuce' };
  const links = seedbed.seedbedLinksByKey([link, lettuce]);

  assert.equal(links.get(JSON.stringify(['bed-a', 'area-a', 'lettuce'])), lettuce);
  assert.equal(links.size, 2);
  assert.equal(seedbed.seedbedLinksByKey(undefined).size, 0);
});

test('a seedbed link may not be repeated', () => {
  assert.equal(seedbed.validDraftSeedbed({ links: [link], manual: [] }), true);
  assert.equal(seedbed.validDraftSeedbed({ links: [link, { ...link }], manual: [] }), false);
});

test('links whose bed, area or crop is gone are dropped; a document with every link current stays as it is', async () => {
  const { withoutStaleLinks } = await loadModule('src/domain/seedbed/seedbed.ts', 'seedbed-stale-links');
  const area = patternArea('alternating', { id: 'area-a' });
  const [a, b] = area.pattern.components.map((entry) => entry.crop.id);
  const crop = (cropKey, areaId = 'area-a', bedId = 'bed-a') => ({ bedId, areaId, cropKey, transplantOnly: true });
  const document = {
    beds: [{ id: 'bed-a', areaPlan: patternPlan(area) }],
    seedbed: { links: [crop(a), crop(b)], manual: [] },
  };
  assert.equal(withoutStaleLinks(document), document);
  const stale = [crop('gone'), crop(a, 'area-gone'), crop(a, 'area-a', 'bed-gone')];
  const pruned = withoutStaleLinks({ ...document, seedbed: { links: [crop(a), ...stale], manual: [] } });
  assert.deepEqual(pruned.seedbed.links, [crop(a)]);
  const sown = { ...area, kind: 'broadcast', pattern: undefined };
  assert.deepEqual(
    withoutStaleLinks({ ...document, beds: [{ id: 'bed-a', areaPlan: patternPlan(sown) }] }).seedbed.links,
    [],
  );
});

test('an area planted in turns whose crops are no longer transplanted is planted at once', () => {
  const inTurns = patternArea('alternating', { id: 'area-a', succession: { turns: 3 } });
  const beds = [{ id: 'bed-a', areaPlan: patternPlan(inTurns) }, { id: 'bed-b' }];
  const linked = seedbed.withTransplantLinks({ beds }, beds);
  assert.equal(linked.seedbed.links.length, 2);
  assert.equal(seedbed.withLinkedSuccession(linked), linked);
  const [first] = linked.seedbed.links;
  const half = { ...linked, seedbed: { links: [first], manual: [] } };
  assert.equal(seedbed.withLinkedSuccession(half), half, 'one crop still transplanted keeps the turns');
  const sown = seedbed.withLinkedSuccession({ ...linked, seedbed: { links: [], manual: [] } });
  const { succession: _turns, ...atOnce } = inTurns;
  assert.deepEqual(sown.beds, [{ id: 'bed-a', areaPlan: patternPlan(atOnce) }, { id: 'bed-b' }]);
});

test('switching one crop of an area leaves the others as they are, also when the area is saved again', () => {
  const inTurns = patternArea('alternating', { id: 'area-a', succession: { turns: 3 } });
  const beds = [{ id: 'bed-a', areaPlan: patternPlan(inTurns) }];
  const { seedbed: both } = seedbed.withTransplantLinks({ beds }, beds);
  const choice = { bedId: 'bed-a', areaId: 'area-a', cropKeys: ['crop-a'] };
  const oneSown = seedbed.setEstablishment(both, { ...choice, method: 'direct' });
  assert.deepEqual(
    oneSown.links.map(({ cropKey }) => cropKey),
    ['crop-b'],
  );
  const saved = { beds, seedbed: oneSown };
  assert.equal(seedbed.withTransplantLinks(saved, beds), saved, 'the crop sown in place stays so');
  const back = seedbed.setEstablishment(oneSown, { ...choice, method: 'transplant' });
  assert.deepEqual(back.links.map(({ cropKey }) => cropKey).sort(), ['crop-a', 'crop-b']);
});

test('a crop planted again at a place that was empty is transplanted, also when it stood there unlinked', () => {
  const area = patternArea('single', { id: 'area-a', occupiedPlantPositions: ['0:0:0'] });
  const bedsOf = (planted) => [{ id: 'bed-a', areaPlan: patternPlan(planted) }];
  const recorded = { beds: bedsOf(area) };
  assert.equal(seedbed.withTransplantLinks(recorded, recorded.beds), recorded, 'a crop that only stands has no link');
  const again = bedsOf({ ...area, occupiedPlantPositions: ['0:0:0', '0:0:1'] });
  const [link] = seedbed.withTransplantLinks({ beds: again }, recorded.beds).seedbed.links;
  assert.deepEqual([link.areaId, link.transplantOnly], ['area-a', true]);
  const { occupiedPlantPositions: _all, ...full } = area;
  assert.equal(seedbed.withTransplantLinks({ beds: bedsOf(full) }, recorded.beds).seedbed.links.length, 1);
  const fewer = { beds: bedsOf({ ...area, occupiedPlantPositions: [] }) };
  assert.equal(seedbed.withTransplantLinks(fewer, recorded.beds), fewer, 'a place freed plants nothing');
});

// An area of two crops, crop-a and crop-b, of which the seedbed has a link for the first alone.
const mixedBed = { id: 'bed-a', areaPlan: patternPlan(patternArea('alternating', { id: 'area-a' })) };
const inMixed = (cropKey) => ({ bedId: 'bed-a', areaId: 'area-a', cropKey });
const firstLinked = { links: [{ ...inMixed('crop-a'), transplantOnly: true }], manual: [] };

test('a crop goes in as a transplant while it is linked', () => {
  assert.equal(cropMethod(firstLinked, mixedBed, inMixed('crop-a')), 'transplant');
  assert.equal(cropMethod(firstLinked, mixedBed, inMixed('crop-b')), 'direct');
  assert.equal(cropMethod(undefined, mixedBed, inMixed('crop-b')), 'direct');
});

test('a crop the saved bed does not grow yet joins as a transplant', () => {
  assert.equal(
    cropMethod(firstLinked, mixedBed, inMixed('crop-new')),
    'transplant',
    'it is linked once the plan is saved',
  );
  assert.equal(cropMethod(firstLinked, { id: 'bed-a' }, inMixed('crop-b')), 'transplant');
});

test('sowing in place the last linked crop of an area leaves it none to transplant', () => {
  const choice = (cropKeys, method = 'direct') => ({ bedId: 'bed-a', areaId: 'area-a', cropKeys, method });
  assert.equal(leavesNoTransplant(firstLinked, choice(['crop-a'])), true);
  assert.equal(leavesNoTransplant(firstLinked, choice(['crop-b'])), false, 'the first crop is still transplanted');
  assert.equal(leavesNoTransplant(firstLinked, choice(['crop-a'], 'transplant')), false);
  assert.equal(leavesNoTransplant(undefined, choice(['crop-a'])), true);
});

test('five seedlings at 80 % survival need seven seeds', () => {
  assert.equal(seedbed.seedbedRecommendation(5, crop, survivingAt(80)).count, 7);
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
