import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

// Red until Part 6n fixes the planting-method select: the file still runs while the function is missing.
const red = { todo: 'red: the planting-method select keeps a sowing managed in the planner (Stage 6)' };

const seedbedModule = await loadModule('src/domain/activities/plannerSeedbed.ts', 'planned-establishment');
const { plannedEstablishment } = seedbedModule;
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
  seedbedPlan: [{ crop: basil, seeds: 10, sources: [] }],
};

const choice = (method) => ({ ...area, cropKeys: ['basil'], method });

test('a round trip through the planting method keeps the sowing the plan makes by hand', red, () => {
  const direct = plannedEstablishment(seedbed, choice('direct'), [handSowing]);
  assert.deepEqual(direct.links, [], 'sowing in place takes the area off the seedbed');
  const back = plannedEstablishment(direct, choice('transplant'), [handSowing]);
  assert.deepEqual(back.links, [managed]);
});

test('without a sowing by hand, a transplant chosen here is sown as the review proposes', red, () => {
  const back = plannedEstablishment({ links: [], manual: [] }, choice('transplant'), []);
  assert.deepEqual(back.links, [{ ...area, cropKey: 'basil', transplantOnly: true }]);
});

test('a sowing by hand marks only the links of the area being switched', red, () => {
  const other = { bedId: 'bed-b', areaId: 'area-b', cropKey: 'basil', transplantOnly: true };
  const back = plannedEstablishment({ links: [other], manual: [] }, choice('transplant'), [handSowing]);
  assert.deepEqual(back.links, [other, managed]);
});
