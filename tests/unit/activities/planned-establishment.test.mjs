import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { plannedEstablishment } = await loadModule('src/domain/activities/plannerSeedbed.ts', 'planned-establishment');
after(cleanupModules);

const basil = { id: 'basil', name: 'Basil' };
const area = { bedId: 'bed-a', areaId: 'area-a' };
const managed = { ...area, cropKey: 'basil', transplantOnly: true, sowingManagedInPlanner: true };
const seedbed = { links: [managed], manual: [] };

const handSowing = {
  id: 'sowing',
  activityType: 'seedbed_sowing',
  bedId: '',
  title: 'Sow basil',
  notes: '',
  plannedDate: '2027-03-01',
  sowingBatchId: 'sowing',
  seedbedLines: [{ crop: basil, planned: 10, buffer: 0, sources: [{ ...area, count: 10 }] }],
};

const choice = (method) => ({ ...area, cropKeys: ['basil'], method });

test('a round trip through the planting method keeps the sowing the plan makes by hand', () => {
  const direct = plannedEstablishment(seedbed, choice('direct'), [handSowing]);
  assert.deepEqual(direct.links, [], 'sowing in place takes the area off the seedbed');
  const back = plannedEstablishment(direct, choice('transplant'), [handSowing]);
  assert.deepEqual(back.links, [managed]);
});

test('without a sowing by hand, a transplant chosen here is sown as the review proposes', () => {
  const back = plannedEstablishment({ links: [], manual: [] }, choice('transplant'), []);
  assert.deepEqual(back.links, [{ ...area, cropKey: 'basil', transplantOnly: true }]);
});

test('a sowing by hand marks only the links of the area being switched', () => {
  const other = { bedId: 'bed-b', areaId: 'area-b', cropKey: 'basil', transplantOnly: true };
  const back = plannedEstablishment({ links: [other], manual: [] }, choice('transplant'), [handSowing]);
  assert.deepEqual(back.links, [other, managed]);
});

test('a sowing by hand for another area leaves the switched area to the review', () => {
  const elsewhere = { bedId: 'bed-b', areaId: 'area-b', count: 10 };
  const sowing = { ...handSowing, seedbedLines: [{ ...handSowing.seedbedLines[0], sources: [elsewhere] }] };
  const back = plannedEstablishment({ links: [], manual: [] }, choice('transplant'), [sowing]);
  assert.deepEqual(back.links, [{ ...area, cropKey: 'basil', transplantOnly: true }]);
});
