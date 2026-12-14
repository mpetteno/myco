import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { gardenWithSeedbedChanges } = await loadModule('src/domain/activities/plannerSeedbed.ts', 'plan-seedbed');
const { sowingCardsByItem, transplantCardsByItem } = await loadModule(
  'src/domain/activities/planCards.ts',
  'plan-cards',
);
const { transplantPositionPlans } = await loadModule('src/domain/activities/planPositions.ts', 'plan-positions');
after(cleanupModules);

const link = (details = {}) => ({ bedId: 'bed', areaId: 'rows', cropKey: 'leek', ...details });
const keyOf = ({ bedId, areaId, cropKey }) => JSON.stringify([bedId, areaId, cropKey]);
const saved = (...links) => new Map(links.map((item) => [keyOf(item), item]));
const garden = (...links) => ({ id: 'garden', beds: [], seedbed: { links, manual: [] } });

test('without a change that applies, the garden is the same object', () => {
  const draft = garden(link({ sowCount: 12 }));
  const links = saved(...draft.seedbed.links);

  assert.equal(gardenWithSeedbedChanges(draft, links, new Map()), draft);
  const sameCount = new Map([[keyOf(link()), { countOnly: true, link: link({ sowCount: 12 }) }]]);
  assert.equal(gardenWithSeedbedChanges(draft, links, sameCount), draft);
  const unknownLink = new Map([
    [keyOf(link({ cropKey: 'kale' })), { countOnly: true, link: link({ cropKey: 'kale' }) }],
  ]);
  assert.equal(gardenWithSeedbedChanges(draft, links, unknownLink), draft);
});

test('a count override replaces or clears the number of seeds of a saved link', () => {
  const draft = garden(link({ sowCount: 12 }), link({ cropKey: 'chard' }));
  const links = saved(...draft.seedbed.links);
  const change = (sowCount) => new Map([[keyOf(link()), { countOnly: true, link: link({ sowCount }) }]]);

  assert.deepEqual(gardenWithSeedbedChanges(draft, links, change(20)).seedbed.links, [
    link({ sowCount: 20 }),
    link({ cropKey: 'chard' }),
  ]);
  assert.deepEqual(gardenWithSeedbedChanges(draft, links, change(undefined)).seedbed.links, [
    link(),
    link({ cropKey: 'chard' }),
  ]);
});

test('a transplant added by hand takes its link over: managed by the plan, for transplanting only', () => {
  const draft = garden(link({ sowCount: 12, sowTarget: 10 }));
  const links = saved(...draft.seedbed.links);
  const taken = { sowingManagedInPlanner: true, transplantOnly: true };

  const existing = new Map([[keyOf(link()), { link: link(), manualTransplantId: 'row' }]]);
  assert.deepEqual(gardenWithSeedbedChanges(draft, links, existing).seedbed.links, [link(taken)]);

  const added = new Map([
    [keyOf(link({ cropKey: 'kale' })), { link: link({ cropKey: 'kale' }), manualTransplantId: 'row' }],
  ]);
  assert.deepEqual(gardenWithSeedbedChanges(draft, links, added).seedbed.links, [
    link({ sowCount: 12, sowTarget: 10 }),
    link({ cropKey: 'kale', ...taken }),
  ]);

  const already = garden(link({ transplantOnly: true }));
  assert.equal(gardenWithSeedbedChanges(already, saved(...already.seedbed.links), existing), already);
});

const leek = { id: 'leek', name: 'Leek' };
const sowing = (id, plants, kind = 'draft') => ({
  id,
  kind,
  row: {
    id,
    ...(kind === 'draft' ? { activityType: 'seedbed_sowing' } : { type: 'seedbed_sowing' }),
    seedbedPlan: plants.map((plant) => ({ plant, planned: 4, buffer: 0, sources: [] })),
  },
});

test('sowings of one crop share a card, and a sowing of several crops stands alone', () => {
  const items = [
    sowing('first', [leek]),
    sowing('second', [leek], 'scheduled'),
    sowing('mixed', [leek, { id: 'chard' }]),
  ];

  const cards = sowingCardsByItem(items);

  assert.equal(cards.get('first'), cards.get('second'));
  assert.equal(cards.get('first').id, 'sowings-leek');
  assert.deepEqual(
    cards.get('first').items.map((item) => item.id),
    ['first', 'second'],
  );
  assert.equal(cards.get('first').row.seedbedPlan, undefined);
  assert.equal(cards.has('mixed'), false);
});

test('transplants of one crop into one area share a card; a draft joins by its position plan', () => {
  const batch = { cropKey: 'leek', source: 'seedbed', positions: ['p1'] };
  const scheduled = {
    id: 'done',
    kind: 'scheduled',
    row: { id: 'done', type: 'transplant', bedId: 'bed', areaId: 'rows', transplantBatch: batch },
  };
  const draft = (id, areaId = 'rows') => ({
    id,
    kind: 'draft',
    row: { id, activityType: 'transplant', bedId: 'bed', areaId },
  });
  const plans = new Map([
    ['draft', { batch: { ...batch, positions: [] }, available: [] }],
    ['elsewhere', { batch, available: [] }],
  ]);

  const cards = transplantCardsByItem(
    [scheduled, draft('draft'), draft('elsewhere', 'other'), draft('unplanned')],
    plans,
  );

  assert.equal(cards.get('done'), cards.get('draft'));
  assert.deepEqual(
    cards.get('done').items.map((item) => item.id),
    ['done', 'draft'],
  );
  assert.notEqual(cards.get('elsewhere'), cards.get('done'));
  assert.equal(cards.has('unplanned'), false);
});

const area = patternArea('single');
const cropKey = area.pattern.plant.id;
const layout = { id: 'garden', beds: [{ ...bed, areaPlan: patternPlan(area) }] };
const empty = { id: 'garden', beds: [{ ...bed }] };
const transplant = (id, details = {}) => ({
  id,
  activityType: 'transplant',
  bedId: bed.id,
  areaId: area.id,
  transplantCropKey: cropKey,
  title: '',
  notes: '',
  plannedDate: '',
  ...details,
});
const review = (details = {}) => ({ base: empty, related: [], transplantReservations: [], ...details });

test('the first dated row of a crop takes every free position, and positions taken are not offered twice', () => {
  const rows = [
    transplant('first', { plannedDate: '2026-04-01' }),
    transplant('second', { plannedDate: '2026-04-08' }),
  ];
  const plans = transplantPositionPlans(rows, layout, review());
  const all = plans.get('first').available;

  assert.ok(all.length > 2);
  assert.deepEqual(plans.get('first').batch.positions, all);
  assert.deepEqual(plans.get('second').batch.positions, []);
  assert.equal(plans.get('first').batch.cropKey, cropKey);

  const [taken, ...rest] = all;
  const batch = { cropKey, source: 'external', positions: [taken] };
  const split = transplantPositionPlans([transplant('first', { transplantBatch: batch }), rows[1]], layout, review());
  assert.deepEqual(split.get('first').batch, batch);
  assert.deepEqual(split.get('second').available, rest);
  assert.deepEqual(split.get('second').batch.positions, rest);
});

test('reserved positions are not free, an undated row takes none, and a row without an area has no plan', () => {
  const [reservedPosition] = transplantPositionPlans([transplant('row')], layout, review()).get('row').available;
  const reservation = {
    id: 'task',
    bedId: bed.id,
    areaId: area.id,
    changes: [
      { bed: bed.id, area: area.id, transplantBatch: { cropKey, source: 'seedbed', positions: [reservedPosition] } },
    ],
  };

  const plans = transplantPositionPlans(
    [transplant('row'), transplant('nowhere', { areaId: undefined }), transplant('gone', { areaId: 'missing' })],
    layout,
    review({ transplantReservations: [reservation] }),
  );

  assert.equal(plans.get('row').available.includes(reservedPosition), false);
  assert.deepEqual(plans.get('row').batch.positions, []);
  assert.equal(plans.has('nowhere'), false);
  assert.equal(plans.has('gone'), false);
});
