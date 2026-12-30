import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { listedPlan, reviewedWork, sowingDate } = await loadModule('src/domain/activities/planReview.ts', 'plan-review');

const { rowProblem, rowsEdited, activityToSchedule, transplantEditsPending } = await loadModule(
  'src/domain/activities/planChecks.ts',
  'plan-checks',
);

const { calendarItems, groupedPlanItems, groupStatus } = await loadModule(
  'src/domain/activities/planCards.ts',
  'plan-groups',
);

const { rowsReadyToSchedule } = await loadModule('src/domain/activities/planPositions.ts', 'plan-ready');

const { seedbedProjection } = await loadModule('src/domain/activities/planSeedbed.ts', 'plan-projection');

const { draftActivityFromProposal, pairedCut, withDraftDetails } = await loadModule(
  'src/domain/activities/newDraftActivities.ts',
  'plan-row-factory',
);

const { planTimings } = await loadModule('src/domain/activities/planTiming.ts', 'plan-timing');

const { recordableTogether } = await loadModule('src/domain/activities/recordTogether.ts', 'plan-together');
after(cleanupModules);

const activity = (id, status, details = {}) => ({ id, status, type: 'other', title: id, sourceVersion: 3, ...details });

const cut = (id, status, sowingId, details = {}) =>
  activity(id, status, { type: 'mulch', greenManureCut: { profile: 'autumn', sowingId }, ...details });

const row = (id, details = {}) => ({
  id,
  activityType: 'other',
  bedId: '',
  title: id,
  notes: '',
  plannedDate: '2026-04-10',
  ...details,
});

const leek = { id: 'leek', name: 'Leek' };

const batch = (positions, details = {}) => ({
  cropKey: 'leek',
  source: 'seedbed',
  positions,
  seedbedCount: positions.length,
  ...details,
});

// The work of a draft at version 3: planned, done from this version and done from the one before.
const reviewedBefore = () => {
  const related = [
    activity('planned', 'planned'),
    activity('done', 'completed'),
    activity('done-earlier', 'completed', { sourceVersion: 2 }),
    activity('sown-earlier', 'completed', { sourceVersion: 2, type: 'seedbed_sowing' }),
    activity('green-sowing', 'completed', { sourceVersion: 2, type: 'planting' }),
    cut('green-cut', 'completed', 'green-sowing', { sourceVersion: 2 }),
    cut('orphan-cut', 'completed', 'gone', { sourceVersion: 2 }),
  ];
  return { related, work: reviewedWork({ related }, 3) };
};

test('reviewed work is sorted by what became of it', () => {
  const { related, work } = reviewedBefore();
  assert.deepEqual(
    work.planned.map((item) => item.id),
    ['planned'],
  );
  assert.deepEqual(
    work.completed.map((item) => item.id),
    ['done', 'sown-earlier'],
    'what the draft still has to do goes by its version',
  );
  assert.equal(work.relatedById.get('planned'), related[0]);
});

test('work done from any version of the draft is listed', () => {
  assert.deepEqual(
    reviewedBefore().work.done.map((item) => item.id),
    ['done', 'done-earlier', 'sown-earlier', 'green-sowing', 'green-cut', 'orphan-cut'],
  );
});

test('the plan lists scheduled, done and cancelled work before the draft rows, and offers a cancelled cut again', () => {
  const related = [
    activity('cancelled-here', 'cancelled'),
    activity('cancelled-earlier', 'cancelled', { sourceVersion: 2 }),
    activity('sowing', 'completed', { type: 'planting' }),
    cut('lone-cut', 'cancelled', 'sowing', { sourceVersion: 2 }),
    cut('unknown-sowing', 'cancelled', 'gone', { sourceVersion: 2 }),
    activity('planned', 'planned'),
  ];
  const review = { related };

  const plan = listedPlan(review, 3, reviewedWork(review, 3), [row('draft')]);

  assert.deepEqual(
    plan.planItems.map((item) => [item.id, item.kind]),
    [
      ['planned', 'scheduled'],
      ['sowing', 'completed'],
      ['cancelled-here', 'cancelled'],
      ['lone-cut', 'cancelled'],
      ['draft', 'draft'],
    ],
  );
  assert.deepEqual(
    [...plan.cancelledCuts].map((item) => item.id),
    ['lone-cut'],
  );

  const replanned = [row('again', { greenManureCut: { profile: 'autumn', sowingId: 'sowing' } })];
  assert.equal(listedPlan(review, 3, reviewedWork(review, 3), replanned).cancelledCuts.size, 0);
});

test('the day of a sowing is the day it was done, else its calendar day, else the date of its draft row', () => {
  const byId = new Map([
    ['done', activity('done', 'completed', { date: '2026-03-01', completedDate: '2026-03-04' })],
    ['planned', activity('planned', 'planned', { date: '2026-03-10' })],
  ]);
  const rows = [row('draft', { plannedDate: '2026-03-20' })];

  assert.equal(sowingDate('done', byId, rows), '2026-03-04');
  assert.equal(sowingDate('planned', byId, rows), '2026-03-10');
  assert.equal(sowingDate('draft', byId, rows), '2026-03-20');
  assert.equal(sowingDate('unknown', byId, rows), '');
  assert.equal(sowingDate(undefined, byId, rows), '');
});

test('a row goes to the calendar without its id, proposal and crop key, with the batch of its position plan', () => {
  const plain = activityToSchedule(row('plain', { proposal: { type: 'other' } }), undefined);
  assert.equal('id' in plain || 'proposal' in plain, false);
  assert.equal(plain.title, 'plain');

  const transplant = activityToSchedule(row('transplant', { activityType: 'transplant' }), {
    batch: batch(['a', 'b']),
    available: ['a', 'b'],
  });
  assert.equal('transplantCropKey' in transplant, false);
  assert.deepEqual(transplant.transplantBatch, batch(['a', 'b']));

  const lines = [{ id: 'line', kind: 'compost', name: 'Compost', grams: 4000, areaIds: ['area'] }];
  const edited = row('layout', { activityType: 'layout', amendments: { choices: { area: 'mix' } } });
  assert.deepEqual(activityToSchedule(edited, undefined, { lines }).amendments, lines);
  assert.equal('amendments' in activityToSchedule(edited, undefined, { lines: [] }), false);

  const sowing = activityToSchedule(row('sowing', { greenManureDraft: { profile: 'autumn', cutDate: '' } }), undefined);
  assert.equal(sowing.greenManureSowing, true);
  assert.equal('greenManureDraft' in sowing, false);

  const cutRow = row('sowing-cut', {
    cutParentId: 'sowing',
    greenManureCut: { profile: 'autumn', sowingId: 'sowing' },
  });
  assert.equal(
    activityToSchedule(cutRow, undefined, undefined, new Set(['sowing'])).greenManureCut.sowingId,
    undefined,
  );
  assert.equal(activityToSchedule(cutRow, undefined).greenManureCut.sowingId, 'sowing');
});

test('a row is refused for its quantities, its positions, its fields, then for the order of a cut and its sowing', () => {
  const check = (details = {}) => ({
    gardenId: 'garden',
    referencesLoaded: true,
    positionPlan: undefined,
    batchIds: new Set(),
    relatedById: new Map(),
    sowingDate: () => '',
    ...details,
  });
  const line = (planned, sources = []) => ({ crop: leek, planned, buffer: 0, sources });
  const sowing = (seedbedLines, details = {}) =>
    row('sowing', { activityType: 'seedbed_sowing', seedbedLines, ...details });
  const destination = { bedId: 'bed', areaId: 'rows', count: 4 };

  assert.equal(rowProblem(row('fine'), check()), undefined);
  assert.equal(rowProblem(row('undated', { plannedDate: '' }), check()), 'planning.invalidDetails');
  assert.equal(
    rowProblem(row('layout'), check({ dressing: 'unknown' })),
    'amendment.waitForAdvice',
    'nothing is sent with its amounts missing',
  );
  assert.equal(rowProblem(row('dressing'), check({ dressing: 'nothing' })), 'amendment.chooseMaterial');
  assert.equal(
    rowProblem(sowing([line(4, [destination])]), check({ referencesLoaded: false })),
    'seedbed.loadingSurvival',
  );
  assert.equal(rowProblem(sowing([line(1.5)]), check()), 'seedbed.checkQuantities');
  assert.equal(rowProblem(sowing([]), check()), 'planning.invalidDetails');

  const transplant = row('transplant', {
    activityType: 'transplant',
    transplantCropKey: 'leek',
    seedbedLines: [line(2)],
  });
  const plan = (positions, available = positions) => ({ batch: batch(positions), available });
  assert.equal(rowProblem(transplant, check({ positionPlan: plan(['a']) })), undefined);
  assert.equal(rowProblem(transplant, check({ positionPlan: plan([]) })), 'activity.invalidTransplantPositions');
  assert.equal(
    rowProblem({ ...transplant, transplantCropKey: 'kale' }, check({ positionPlan: plan(['a']) })),
    'activity.invalidTransplantPositions',
  );
  assert.equal(
    rowProblem(transplant, check({ positionPlan: plan(['a'], ['b']) })),
    'activity.invalidTransplantPositions',
  );

  const cutRow = row('cut', { cutParentId: 'sowing', greenManureCut: { profile: 'autumn', sowingId: 'sowing' } });
  assert.equal(rowProblem(cutRow, check()), 'greenManure.scheduleSowingFirst');
  assert.equal(rowProblem(cutRow, check({ recordingDone: true })), 'greenManure.waitForSowing');
  const together = check({ batchIds: new Set(['sowing']) });
  assert.equal(rowProblem(cutRow, together), undefined);
  assert.equal(rowProblem(cutRow, { ...together, recordingDone: true }), 'greenManure.waitForSowing');
  assert.equal(rowProblem(cutRow, { ...together, sowingDate: () => '2026-05-01' }), 'greenManure.cutDateOrder');
});

test('a green manure cut dated on its sowing day can be scheduled', () => {
  const cutRow = row('cut', { greenManureCut: { profile: 'autumn', sowingId: 'sowing' } });
  const check = (sown) => ({
    gardenId: 'garden',
    referencesLoaded: true,
    positionPlan: undefined,
    batchIds: new Set(),
    relatedById: new Map(),
    sowingDate: () => sown,
  });
  assert.equal(rowProblem(cutRow, check(cutRow.plannedDate)), undefined);
  assert.equal(rowProblem(cutRow, check('2026-04-11')), 'greenManure.cutDateOrder');
});

test('the plan is edited once a row is new or saves differently; a transplant edit once its batch differs', () => {
  const initial = [row('a'), row('b')];

  assert.equal(rowsEdited(initial, initial), false);
  assert.equal(rowsEdited([{ ...initial[0] }, initial[1]], initial), false);
  assert.equal(rowsEdited([{ ...initial[0], notes: 'more' }, initial[1]], initial), true);
  assert.equal(rowsEdited([...initial, row('c')], initial), true);

  const activity = { transplantBatch: batch(['a', 'b']) };
  assert.equal(transplantEditsPending([]), false);
  assert.equal(transplantEditsPending([{ activity, batch: batch(['a', 'b']) }]), false);
  assert.equal(transplantEditsPending([{ activity, batch: batch(['a']) }]), true);
  assert.equal(transplantEditsPending([{ activity, batch: batch(['a', 'b'], { seedbedCount: 1 }) }]), true);
});

test('a transplant edit that only reorders its positions is not pending', () => {
  const activity = { transplantBatch: batch(['a', 'b', 'c']) };
  assert.equal(transplantEditsPending([{ activity, batch: batch(['c', 'a', 'b']) }]), false);
  assert.equal(transplantEditsPending([{ activity, batch: batch(['c', 'a', 'd']) }]), true);
});

test('cards stand once in the list; a transplant card has work left while a draft has or can take positions', () => {
  const draft = (id, details = {}) => ({ id, kind: 'draft', row: row(id, details) });
  const scheduled = (id) => ({ id, kind: 'scheduled', activity: activity(id, 'planned') });
  const items = [scheduled('first'), draft('second'), draft('alone'), draft('third')];
  const card = { id: 'card', kind: 'transplant-card', proposal: {}, items: [items[0], items[1], items[3]] };
  const transplants = new Map([
    ['first', card],
    ['second', card],
    ['third', card],
  ]);

  const groups = groupedPlanItems(items, { transplants, sowings: new Map() });
  assert.deepEqual(groups, [card, items[2]]);

  assert.equal(groupStatus(items[2], new Map()), 'remaining');
  assert.equal(groupStatus(card, new Map()), 'scheduled');
  assert.equal(groupStatus(card, new Map([['second', { batch: batch([]), available: ['a'] }]])), 'remaining');
  const sowings = { id: 'sowings', kind: 'sowing-card', proposal: {}, items: [scheduled('sown')] };
  assert.equal(groupStatus(sowings, new Map()), 'scheduled');
  assert.equal(groupStatus({ ...sowings, items: [draft('to-sow')] }, new Map()), 'remaining');

  const dated = draft('dated');
  const undated = [draft('open', { plannedDate: '' }), draft('also-open', { plannedDate: '' })];
  const days = { ...card, items: [dated, ...undated] };
  const cards = new Map([dated, ...undated].map((item) => [item.id, days]));
  const free = new Map(undated.map((item) => [item.id, { batch: batch([]), available: ['a'] }]));
  assert.deepEqual(calendarItems([dated, ...undated, items[2]], cards, free), [undated[0], items[2]]);
  const placed = new Map([...free, ['dated', { batch: batch(['b']), available: ['b'] }]]);
  assert.deepEqual(calendarItems([dated, ...undated], cards, placed), [dated, undated[0]]);
  const full = new Map(undated.map((item) => [item.id, { batch: batch([]), available: [] }]));
  assert.deepEqual(calendarItems(undated, cards, full), []);
  const batched = draft('batched', { plannedDate: '', transplantBatch: batch(['c']) });
  const withBatch = new Map([...cards, ['batched', { ...days, items: [...undated, batched] }]]);
  assert.deepEqual(calendarItems([...undated, batched], withBatch, full), [batched]);
});

test('a transplant is ready for the calendar once it has a date and positions; other rows always are', () => {
  const rows = [row('plain'), row('placed'), row('undated', { plannedDate: '' }), row('empty')];
  const plans = new Map([
    ['placed', { batch: batch(['a']), available: ['a'] }],
    ['undated', { batch: batch(['b']), available: ['b'] }],
    ['empty', { batch: batch([]), available: [] }],
  ]);

  assert.deepEqual(
    rowsReadyToSchedule(rows, plans).map((item) => item.id),
    ['plain', 'placed'],
  );
});

test('a transplant into an area the planner cannot lay out asks to fix the area and stays off the calendar', () => {
  const transplant = row('unplaced', {
    activityType: 'transplant',
    areaId: 'rows',
    seedbedLines: [{ crop: leek, planned: 2, buffer: 0, sources: [] }],
  });
  const check = {
    gardenId: 'garden',
    referencesLoaded: true,
    positionPlan: undefined,
    batchIds: new Set(),
    relatedById: new Map(),
    sowingDate: () => '',
  };

  assert.equal(rowProblem(transplant, check), 'planning.fixTransplantArea');
  assert.deepEqual(
    rowsReadyToSchedule([transplant, row('plain')], new Map()).map((item) => item.id),
    ['plain'],
  );
});

test('rows are left alone without seedbed changes, and a transplant added by hand takes the lines its links give', () => {
  const area = patternArea('single', { id: 'rows' });
  const garden = {
    id: 'garden',
    beds: [{ ...bed, areaPlan: patternPlan(area) }],
    seedbed: {
      links: [{ bedId: bed.id, areaId: 'rows', cropKey: area.pattern.crop.id, transplantOnly: true }],
      manual: [],
    },
  };
  const manual = row('manual', { activityType: 'transplant', bedId: bed.id, areaId: 'rows' });
  const batchRow = { ...manual, id: 'batch', sowingBatchId: 'batch' };
  const sowing = row('sowing', { activityType: 'seedbed_sowing' });
  const changes = new Map([['key', { manualTransplantId: 'manual', link: garden.seedbed.links[0] }]]);

  assert.equal(seedbedProjection(garden, new Map())(manual), manual);
  const project = seedbedProjection(garden, changes);
  assert.equal(project(sowing), sowing);
  assert.equal(project(batchRow), batchRow);
  assert.deepEqual(
    project(manual).seedbedLines.map((line) => [line.crop.id, line.sources.map((source) => source.areaId)]),
    [[area.pattern.crop.id, ['rows']]],
  );
});

const language = {
  t: (key) => key,
  locale: 'en',
  display: { crop: (crop) => crop.name, planting: (crop) => crop.name, area: (area) => `crop of ${area.id}` },
};

const context = {
  source: { garden: { id: 'garden', beds: [] }, version: 3 },
  review: { base: { beds: [] }, related: [] },
};

test('a new row carries its proposal only when the review proposed it; saved details never move it', () => {
  const proposal = { type: 'seedbed_sowing', seedbedLines: [{ crop: leek, planned: 4, buffer: 0, sources: [] }] };

  const proposed = draftActivityFromProposal(proposal, { automatic: true }, context, language);
  const byHand = draftActivityFromProposal(proposal, { automatic: false }, context, language);

  assert.equal(proposed.proposal, proposal);
  assert.equal(byHand.proposal, undefined);
  assert.notEqual(proposed.id, byHand.id);
  assert.equal(proposed.activityType, 'seedbed_sowing');
  assert.equal(proposed.bedId, '');
  assert.equal(proposed.plannedDate, '');
  assert.match(proposed.title, /Leek/);
  assert.deepEqual([proposed.workRecap, proposed.workItems], ['', []]);

  const saved = {
    activityKey: 'key',
    activityType: 'other',
    bedId: 'elsewhere',
    areaId: 'area',
    transplantCropKey: 'kale',
    title: 'Mine',
    notes: 'kept',
    plannedDate: '2026-04-02',
  };
  const restored = withDraftDetails(proposed, saved);
  assert.deepEqual(
    [restored.title, restored.notes, restored.plannedDate, restored.activityType, restored.bedId, restored.areaId],
    ['Mine', 'kept', '2026-04-02', 'seedbed_sowing', '', undefined],
  );
  assert.equal('activityKey' in restored, false);
});

test('a green manure sowing with a cut planned carries the cut as a row of its own', () => {
  const sowing = row('sowing', { activityType: 'planting', bedId: 'bed', areaId: 'area' });
  assert.deepEqual(pairedCut(sowing, context, language), []);

  const plan = { profile: 'autumn', cutDate: '2027-04-01', nextCropDate: '2027-05-01', cutDetails: { notes: 'mine' } };
  const [cutRow] = pairedCut({ ...sowing, greenManureDraft: plan }, context, language);

  assert.equal(cutRow.id, 'sowing-cut');
  assert.equal(cutRow.cutParentId, 'sowing');
  assert.equal(cutRow.activityType, 'mulch');
  assert.deepEqual(
    [cutRow.bedId, cutRow.areaId, cutRow.plannedDate, cutRow.notes],
    ['bed', 'area', '2027-04-01', 'mine'],
  );
  assert.deepEqual(cutRow.greenManureCut, { profile: 'autumn', sowingId: 'sowing', nextCropDate: '2027-05-01' });
  assert.match(cutRow.title, /greenManure\.cut/);
  assert.equal(cutRow.workItems.length, 2);
});

test('a cut is timed from the day of its sowing, and nothing else is timed before the reference data loads', () => {
  const cutRow = row('cut', { cutParentId: 'sowing', greenManureCut: { profile: 'autumn', sowingId: 'sowing' } });
  const use = (details = {}) => ({
    garden: { id: 'garden', beds: [] },
    today: '2026-09-01',
    references: null,
    loaded: false,
    rows: [cutRow, row('plain')],
    outdoor: [],
    windows: { windowsBySowing: new Map(), linkedUndatedSowings: new Set() },
    timedActivity: (item) => ({ type: item.activityType, bedId: item.bedId }),
    turns: new Map(),
    sowingDate: () => '',
    ...details,
  });

  const untimed = planTimings(use());
  assert.equal(untimed(cutRow), undefined);
  assert.equal(untimed(row('plain')), undefined);

  const timing = planTimings(use({ sowingDate: (id) => (id === 'sowing' ? '2026-10-01' : '') }))(cutRow);
  assert.equal(timing.recommended.length, 1);
  assert.equal(timing.suggestedDay, timing.recommended[0].start);
  assert.ok(timing.suggestedDay > '2026-10-01');
});

test('a planting and mulch are titled with what their area grows; a cleared area, and other work, are not', () => {
  const garden = { id: 'garden', beds: [{ ...bed, areaPlan: patternPlan(patternArea('single')) }] };
  const areaId = garden.beds[0].areaPlan.areas[0].id;
  const planned = { ...context, source: { garden, version: 3 } };
  const title = (proposal) =>
    draftActivityFromProposal({ bedId: bed.id, areaId, ...proposal }, { automatic: true }, planned, language).title;

  const change = { facet: 'crop', bed: bed.id, area: areaId, before: null };
  assert.equal(
    title({ type: 'planting', changes: [{ ...change, after: {} }] }),
    `activity.type.planting · crop of ${areaId} · editor.areaNumber`,
  );
  assert.equal(
    title({ type: 'planting', changes: [{ ...change, after: null }] }),
    'activity.clearCrop · editor.areaNumber',
  );
  assert.equal(title({ type: 'mulch' }), `activity.type.mulch · crop of ${areaId} · editor.areaNumber`);
  assert.equal(title({ type: 'other' }), 'activity.type.other · editor.areaNumber');
});

test('work that asks for nothing can be recorded together: a card by its next transplant, a cut once its sowing is done', () => {
  const draft = (value) => ({ id: value.id, row: value, kind: 'draft' });
  const scheduled = (value) => ({ id: value.id, activity: value, kind: 'scheduled' });
  const sown = activity('sown', 'completed', { type: 'planting' });
  const waiting = activity('waiting', 'planned', { type: 'planting' });
  const transplants = (id, items) => ({ id, kind: 'transplant-card', proposal: {}, items });
  const turn = (number) =>
    draft(row(`turn-${number}`, { activityType: 'transplant', proposal: { turn: { number, of: 3 } } }));
  const day = (id, plannedDate) => draft(row(id, { activityType: 'transplant', plannedDate }));
  const done = { ...scheduled(activity('done', 'completed', { type: 'transplant' })), kind: 'completed' };
  const groups = [
    draft(row('planting', { activityType: 'planting' })),
    draft(row('sowing', { activityType: 'seedbed_sowing' })),
    draft(row('transplant', { activityType: 'transplant' })),
    draft(row('cut-early', { activityType: 'mulch', greenManureCut: { profile: 'autumn', sowingId: 'waiting' } })),
    scheduled(cut('cut-ready', 'planned', 'sown')),
    scheduled(waiting),
    { ...scheduled(sown), kind: 'completed' },
    { id: 'card', kind: 'sowing-card', proposal: {}, items: [] },
    transplants('turns', [turn(3), turn(2), done]),
    transplants('days', [day('late', '2026-05-09'), day('empty', '2026-05-01'), day('early', '2026-05-02')]),
    transplants('calendar', [turn(1), scheduled(activity('booked', 'planned', { type: 'transplant' }))]),
    transplants('over', [done]),
  ];
  const plants = { batch: { positions: ['0:0:0'] }, available: [] };
  const plans = new Map(['turn-1', 'turn-2', 'turn-3', 'late', 'early'].map((id) => [id, plants]));
  const related = new Map([sown, waiting].map((value) => [value.id, value]));
  assert.deepEqual(
    recordableTogether(groups, related, plans).map(({ id, item }) => [id, item.id]),
    [
      ['planting', 'planting'],
      ['cut-ready', 'cut-ready'],
      ['waiting', 'waiting'],
      ['turns', 'turn-2'],
      ['days', 'early'],
      ['calendar', 'booked'],
    ],
  );
});
