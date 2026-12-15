import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { gardenWithSeedbedChanges } = await loadModule('src/domain/activities/plannerSeedbed.ts', 'plan-seedbed');

const { sowingCardsByItem, transplantCardsByItem } = await loadModule(
  'src/domain/activities/planCards.ts',
  'plan-cards',
);

const { areaHasTransplantWork, transplantCardPositions, transplantPositionPlans } = await loadModule(
  'src/domain/activities/planPositions.ts',
  'plan-positions',
);

const { transplantArea } = await loadModule('src/domain/activities/transplantPositions.ts', 'transplant-positions');

const {
  outdoorPlantings,
  seedbedSowings,
  sowingWindowsOf,
  timedTransplant,
  transplantOptionsIn,
  transplantSupplyPlans,
} = await loadModule('src/domain/activities/planTransplants.ts', 'plan-transplants');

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

test('a card sorts its positions: reserved, taken by its other days, free for the active day', () => {
  const target = transplantArea(layout, { bedId: bed.id, areaId: area.id });
  const scope = { bedId: bed.id, areaId: area.id };
  const use = (details = {}) => ({ scope, drafts: [], otherEdits: [], ...details });
  const all = transplantCardPositions(target, cropKey, review(), use()).available;
  const [reservedPosition, otherDay, activeDay, edited, ...free] = all;
  assert.ok(free.length > 0);
  const reservation = {
    id: 'task',
    bedId: bed.id,
    areaId: area.id,
    changes: [
      { bed: bed.id, area: area.id, transplantBatch: { cropKey, source: 'seedbed', positions: [reservedPosition] } },
    ],
  };
  const reserved = review({ transplantReservations: [reservation] });
  const drafts = [
    { id: 'other', positions: [otherDay] },
    { id: 'active', positions: [activeDay] },
  ];

  const positions = transplantCardPositions(
    target,
    cropKey,
    reserved,
    use({ drafts, activeDraftId: 'active', otherEdits: [edited] }),
  );

  assert.deepEqual(positions.planted, []);
  assert.deepEqual(positions.scheduled, [reservedPosition]);
  assert.deepEqual(positions.assigned, [otherDay]);
  assert.deepEqual(positions.available, [activeDay, ...free]);
  assert.deepEqual(positions.counts, { scheduled: 1, planted: 0, remaining: all.length - 3 });

  const editing = transplantCardPositions(target, cropKey, reserved, use({ editedTaskId: 'task' }));
  assert.deepEqual(editing.scheduled, []);
  assert.deepEqual(editing.available, all);
  assert.equal(editing.counts.scheduled, 1);

  const wholeArea = review({ transplantReservations: [{ ...reservation, changes: [{ bed: bed.id, area: area.id }] }] });
  assert.deepEqual(transplantCardPositions(target, cropKey, wholeArea, use()).available, []);
});

test('an area has transplant work once one is scheduled or done there, or a draft row has taken positions', () => {
  const scope = { bedId: bed.id, areaId: area.id };
  const scheduled = { id: 'task', type: 'transplant', bedId: bed.id, areaId: area.id };
  const batch = { cropKey, source: 'seedbed', positions: ['position'] };

  assert.equal(areaHasTransplantWork(scope, [], [transplant('row')]), false);
  assert.equal(areaHasTransplantWork(scope, [{ ...scheduled, type: 'planting' }], []), false);
  assert.equal(areaHasTransplantWork(scope, [{ ...scheduled, areaId: 'other' }], []), false);
  assert.equal(areaHasTransplantWork(scope, [scheduled], []), true);
  assert.equal(areaHasTransplantWork(scope, [], [transplant('row', { transplantBatch: batch })]), true);
  assert.equal(
    areaHasTransplantWork(scope, [], [transplant('row', { areaId: 'other', transplantBatch: batch })]),
    false,
  );
});

const chard = { id: 'chard', name: 'Chard' };

const supply = (plant, bedId = 'bed', areaId = 'rows', count = 6) => ({
  plant,
  planned: count,
  buffer: 0,
  sources: [{ bedId, areaId, count }],
});

const planRow = (id, details) => ({ id, bedId: 'bed', title: id, notes: '', plannedDate: '', ...details });

test('the transplant options of a bed or of one area', () => {
  const options = [supply(leek), supply(chard, 'bed', 'edge'), supply(leek, 'other', 'rows')];

  assert.deepEqual(transplantOptionsIn(options, { bedId: 'bed' }), options.slice(0, 2));
  assert.deepEqual(transplantOptionsIn(options, { bedId: 'bed', areaId: 'edge' }), [options[1]]);
  assert.deepEqual(transplantOptionsIn(options, {}), options);
});

test('a transplant row is timed with its batch, and one added by hand with the options of its scope', () => {
  const options = [supply(leek), supply(chard)];
  const batch = { cropKey: 'leek', source: 'seedbed', positions: ['p1', 'p2'] };
  const proposed = planRow('proposed', { activityType: 'transplant', areaId: 'rows', seedbedPlan: [supply(leek)] });
  const byHand = planRow('by-hand', { activityType: 'transplant', areaId: 'rows', transplantCropKey: 'chard' });

  const timed = timedTransplant(proposed, batch, false, options);
  assert.equal(timed.transplantBatch, batch);
  assert.deepEqual(
    timed.seedbedPlan.map((line) => [line.planned, line.sources[0].count]),
    [[2, 2]],
  );
  assert.deepEqual(timedTransplant(byHand, undefined, true, options).seedbedPlan, [options[1]]);
  assert.equal(timedTransplant(byHand, undefined, false, options).seedbedPlan, undefined);
  assert.deepEqual(timedTransplant(proposed, undefined, true, options).seedbedPlan, [supply(leek)]);
});

test('outdoor plantings are the transplants and direct sowings, and a batch without positions has no day', () => {
  const rows = [
    planRow('transplant', { activityType: 'transplant', plannedDate: '2026-04-10' }),
    planRow('empty', { activityType: 'transplant', plannedDate: '2026-04-11' }),
    planRow('sowing', { activityType: 'seedbed_sowing', plannedDate: '2026-03-01' }),
    planRow('weeding', { activityType: 'other', plannedDate: '2026-04-12' }),
    planRow('direct', { activityType: 'planting', plannedDate: '2026-04-13' }),
  ];
  const emptyBatch = { cropKey: 'leek', source: 'seedbed', positions: [] };
  const activityOf = (row) => ({
    type: row.activityType,
    ...(row.id === 'empty' ? { transplantBatch: emptyBatch } : {}),
  });
  const committed = [
    { id: 'done', type: 'transplant', date: '2026-04-01', completedDate: '2026-04-02', status: 'completed' },
  ];

  const outdoor = outdoorPlantings(rows, committed, activityOf);

  assert.deepEqual(
    outdoor.map(({ id, date }) => [id, date]),
    [
      ['transplant', '2026-04-10'],
      ['empty', ''],
      ['direct', '2026-04-13'],
      ['done', '2026-04-02'],
    ],
  );
});

test('seedbed sowings come from the rows and the scheduled or done activities that have lines', () => {
  const rows = [
    planRow('draft', {
      activityType: 'seedbed_sowing',
      plannedDate: '2026-03-01',
      seedbedPlan: [supply(leek)],
      sowingBatchId: 'b',
    }),
    planRow('no-lines', { activityType: 'seedbed_sowing', seedbedPlan: [] }),
    planRow('transplant', { activityType: 'transplant', seedbedPlan: [supply(leek)] }),
  ];
  const committed = [
    { id: 'sown', type: 'seedbed_sowing', title: 'Sown', date: '2026-02-01', seedbedPlan: [supply(chard)] },
  ];

  assert.deepEqual(seedbedSowings(rows, committed), [
    { id: 'draft', date: '2026-03-01', title: 'draft', lines: [supply(leek)], batchId: 'b' },
    { id: 'sown', date: '2026-02-01', title: 'Sown', lines: [supply(chard)], batchId: undefined },
  ]);
});

test('a transplant is supplied by the sowing for its destination; a hidden sowing only where no visible one is', () => {
  const sowingOf = (id, plant, date = '2026-03-01') => ({ id, date, title: id, lines: [supply(plant)] });
  const outdoor = [
    {
      id: 'leeks',
      activity: { type: 'transplant', bedId: 'bed', areaId: 'rows', seedbedPlan: [supply(leek)] },
      date: '',
    },
    {
      id: 'chards',
      activity: { type: 'transplant', bedId: 'bed', areaId: 'rows', seedbedPlan: [supply(chard)] },
      date: '',
    },
    {
      id: 'bought',
      activity: {
        type: 'transplant',
        seedbedPlan: [supply(leek)],
        transplantBatch: { cropKey: 'leek', source: 'external', positions: ['p1'] },
      },
      date: '',
    },
    { id: 'direct', activity: { type: 'planting' }, date: '' },
  ];
  const input = {
    options: [],
    selections: {},
    visibleSowings: [sowingOf('visible', leek)],
    hiddenSowings: [sowingOf('hidden-leek', leek), sowingOf('hidden-chard', chard, '')],
    references: null,
    loaded: false,
  };

  const plans = transplantSupplyPlans(outdoor, input);

  assert.deepEqual([...plans.keys()], ['leeks', 'chards']);
  assert.deepEqual(
    plans.get('leeks').batches.map((batch) => batch.selected.id),
    ['visible'],
  );
  assert.deepEqual(
    plans.get('chards').batches.map((batch) => [batch.selected.id, batch.issue]),
    [['hidden-chard', 'undated']],
  );
  assert.deepEqual([...plans.get('leeks').plants.keys()], ['leek']);

  const { windowsBySowing, linkedUndatedSowings } = sowingWindowsOf(plans);
  assert.equal(windowsBySowing.size, 0);
  assert.deepEqual([...linkedUndatedSowings].sort(), ['hidden-chard', 'visible']);
});

test('a sowing takes the sowing window of each transplant it is chosen for', () => {
  const window = { plant: leek, transplantDate: '2026-04-10', window: { start: '2026-02-01', end: '2026-02-20' } };
  const plans = new Map([
    ['first', { date: '2026-04-10', batches: [{ plant: leek, selected: { id: 'sowing' } }], windows: [window] }],
    [
      'second',
      {
        date: '2026-05-01',
        batches: [{ plant: leek, selected: { id: 'sowing' } }, { plant: chard }],
        windows: [{ ...window, transplantDate: '2026-05-01' }],
      },
    ],
  ]);

  const { windowsBySowing, linkedUndatedSowings } = sowingWindowsOf(plans);

  assert.deepEqual(
    [...windowsBySowing.get('sowing').values()].map((value) => value.transplantDate),
    ['2026-04-10', '2026-05-01'],
  );
  assert.equal(linkedUndatedSowings.size, 0);
});
