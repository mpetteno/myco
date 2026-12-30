/*
 * An area planted a part at a time, from the draft to its days: a transplant for each turn left,
 * the plants each takes, and the days that follow one another through the season. Turns done late,
 * out of order, with plants missing or harvested since move only what is left.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { entry, plantCatalogue, references, window } from '../../support/fixtures/advice.mjs';
import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/activities/turns-modules.ts', 'turns');
after(cleanupModules);

const today = '2027-02-15';
const lettuce = { ...snapshot, id: 'lettuce', name: 'Lettuce' };
const basil = { ...snapshot, id: 'basil', name: 'Basil' };
const scope = { bedId: bed.id, areaId: 'area-a' };
const single = { kind: 'single', crop: lettuce, plantSpacingCm: 30 };

// Twelve lettuces in three turns, transplanted from March to June and in August and September.
const area = (values = {}) => patternArea('single', { pattern: single, succession: { turns: 3 }, ...values });

const garden = (planned = area(), cropKeys = ['lettuce']) => ({
  id: 'garden',
  version: 4,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
  beds: [{ ...bed, areaPlan: patternPlan(planned) }],
  seedbed: { links: cropKeys.map((cropKey) => ({ ...scope, cropKey, transplantOnly: true })), manual: [] },
});

const catalogue = (guidance = [{ crop_id: 'lettuce', cultivar_id: null, succession_days: 14 }]) =>
  references({
    plantCatalogue: plantCatalogue({ crops: [lettuce, basil].map((crop) => ({ ...crop, version: 1 })) }),
    plant_guidance: guidance,
    plant_calendar_entries: [entry({ crop_id: 'lettuce', activity: 'transplant' })],
    calendar_windows: [
      window({ id: 'spring', start_month: 3, end_month: 6 }),
      window({ id: 'late', start_month: 8, end_month: 9 }),
    ],
  });

const emptyBase = (planned) => ({ ...garden(planned), beds: [{ ...bed, areaPlan: patternPlan() }] });

// The garden as recorded with these plants standing: a record holds no turns.
const standingBase = (planted) => garden({ ...area(), succession: undefined, occupiedPlantPositions: planted });

// The garden once the transplants done are recorded: bare before the first.
const recordedBase = (related) => {
  const planted = related.flatMap((activity) => activity.completedTransplantPositions ?? []);
  return planted.length ? standingBase(planted) : emptyBase(area());
};

// The review of a draft: its planting is proposed while the ground differs from it.
const review = (related = [], base = recordedBase(related)) => ({
  base,
  baseId: 'record',
  baseVersion: 1,
  proposals: [
    { type: 'planting', ...scope, changes: [{ facet: 'crop', bed: bed.id, area: 'area-a', before: null, after: {} }] },
  ],
  related,
  transplantReservations: related
    .filter(({ status }) => status === 'planned')
    .map(({ id, transplantBatch }) => ({
      id,
      ...scope,
      changes: [{ facet: 'transplant-positions', bed: bed.id, area: 'area-a', transplantBatch }],
    })),
});

const language = {
  t: model.english,
  locale: 'en',
  display: { crop: (crop) => crop.name, area: () => 'Lettuce', entry: (value) => value.name },
};

// The plan of a draft: a row for each proposal, with the changes a person made to it.
function plan({ draft = garden(), related = [], base, data = catalogue(), changes = {}, on = today } = {}) {
  const reviewed = review(related, base);
  const proposals = model.draftProposals(draft, reviewed).filter(({ type }) => type === 'transplant');
  const source = { draftId: 'draft', version: 4, title: 'Spring', garden: draft };
  const rows = proposals.map((proposal) => {
    const row = model.draftActivityFromProposal(proposal, { automatic: true }, { source, review: reviewed }, language);
    return {
      ...row,
      id: `row-${proposal.transplantCropKey}-${proposal.turn?.number ?? 'all'}`,
      ...changes[proposal.turn?.number],
    };
  });
  const input = {
    source,
    review: reviewed,
    proposals,
    garden: draft,
    seedbedChanges: new Map(),
    rows,
    removed: [],
    removedStoredKeys: new Set(),
    references: { data, loaded: true },
    transplantOptions: [],
    today: on,
    language,
  };
  return { input, proposals, rows, view: model.planView(input) };
}

const listed = ({ view }) => [...view.turns.values()].flat();
const numbers = ({ proposals }) => proposals.map(({ turn }) => turn?.number);
const counts = (planned) => listed(planned).map(({ plants }) => plants);
const days = (planned) => listed(planned).map(({ day, timing }) => day || timing?.suggestedDay);

const positions = () => {
  const { points } = model.transplantArea(garden(), scope);
  return [...points].sort((a, b) => a.yCm - b.yCm || a.xCm - b.xCm).map(({ positionId }) => positionId);
};

const transplanted = (id, planted, date, values = {}) => ({
  id,
  type: 'transplant',
  title: 'Transplant',
  ...scope,
  date,
  status: 'completed',
  completedDate: date,
  sourceVersion: 3,
  transplantCropKey: 'lettuce',
  transplantBatch: { cropKey: 'lettuce', source: 'external', seedbedCount: 0, positions: planted },
  completedTransplantPositions: planted,
  ...values,
});

const scheduled = (id, planted, date) =>
  transplanted(id, planted, date, {
    status: 'planned',
    completedDate: undefined,
    completedTransplantPositions: undefined,
  });

test('each turn is a transplant of its own, with its plants, its name and its day', () => {
  const planned = plan();
  assert.deepEqual(numbers(planned), [1, 2, 3]);
  assert.deepEqual(
    planned.proposals.map(({ turn }) => turn.of),
    [3, 3, 3],
  );
  assert.equal(new Set(planned.proposals.map(model.activityKey)).size, 3);
  assert.deepEqual(counts(planned), [4, 4, 4]);
  assert.match(planned.rows[1].title, /turn 2 of 3$/);
  assert.deepEqual(days(planned), ['2027-03-06', '2027-03-20', '2027-04-03']);
  assert.deepEqual([...model.suggestedDates(planned.input, new Set()).values()], days(planned));
  assert.deepEqual(
    planned.view.calendar.map(({ suggestedDay }) => suggestedDay),
    days(planned),
  );
});

test('an area planted at once has one transplant, as before', () => {
  const planned = plan({ draft: garden(area({ succession: undefined })) });
  assert.deepEqual(numbers(planned), [undefined]);
  assert.equal(planned.view.turns.size, 0);
  assert.doesNotMatch(planned.rows[0].title, /turn/);
});

// The plan the day after the first turn went in, five days late.
function afterLateTurn() {
  const first = positions().slice(0, 4);
  return { first, late: plan({ related: [transplanted('done', first, '2027-03-11')], on: '2027-03-12' }) };
}

test('a turn done late moves the days of the others', () => {
  assert.deepEqual(days(afterLateTurn().late), ['2027-03-11', '2027-03-27', '2027-04-10']);
});

test('the plants of a turn done are not offered again', () => {
  const { first, late } = afterLateTurn();
  assert.deepEqual(numbers(late), [2, 3]);
  assert.deepEqual(counts(late), [4, 4, 4]);
  for (const row of late.rows)
    assert.ok(late.view.positionPlans.get(row.id).available.every((position) => !first.includes(position)));
});

test('a turn whose day has passed goes to the weekend that comes', () => {
  const done = transplanted('done', positions().slice(0, 4), '2027-03-06');
  assert.deepEqual(days(plan({ related: [done], on: '2027-05-04' })), ['2027-03-06', '2027-05-08', '2027-05-22']);
});

test('places harvested since stay free, also when the last turn is done', () => {
  const all = positions();
  const related = [transplanted('a', all.slice(0, 4), '2027-03-06'), transplanted('b', all.slice(4, 8), '2027-03-20')];
  // The draft followed the harvest of the first turn: its places are empty in it.
  const draft = garden(area({ occupiedPlantPositions: all.slice(4) }));
  const planned = plan({ draft, related, base: standingBase(all.slice(4, 8)), on: '2027-03-25' });
  assert.deepEqual(numbers(planned), [3]);
  assert.deepEqual(planned.view.positionPlans.get('row-lettuce-3').available.toSorted(), all.slice(8).sort());
  const last = transplanted('c', all.slice(8), '2027-04-03');
  assert.deepEqual(plan({ draft, related: [...related, last], base: standingBase(all.slice(4)) }).proposals, []);
});

test('empty places a draft plants again are one transplant of those places, in turns or not', () => {
  const all = positions();
  const base = standingBase(all.slice(4));
  // The plants that stand went in at once, so the places filled now are no turn.
  for (const succession of [undefined, { turns: 3 }]) {
    const draft = garden(area({ succession, occupiedPlantPositions: [...all.slice(4), all[1], all[2]] }));
    const planned = plan({ draft, base });
    assert.deepEqual(numbers(planned), [undefined]);
    assert.deepEqual(
      planned.view.positionPlans.get(planned.rows[0].id).batch.positions.toSorted(),
      [all[1], all[2]].sort(),
    );
  }
  // In turns under way they go in with the turns left.
  const done = [transplanted('a', all.slice(0, 4), '2027-03-06'), transplanted('b', all.slice(4, 8), '2027-03-20')];
  const draft = garden(area({ occupiedPlantPositions: [...all.slice(4), all[1]] }));
  const under = plan({ draft, related: done, base: standingBase(all.slice(4, 8)) });
  assert.deepEqual(numbers(under), [3]);
  assert.deepEqual(counts(under), [4, 4, 5]);
  // A place the draft takes the plant out of is not one it plants.
  const removing = garden(area({ succession: undefined, removedPlantPositions: [all[4]] }));
  const without = standingBase(all.filter((position) => position !== all[4]));
  assert.deepEqual(plan({ draft: removing, base: without }).proposals, []);
});

// A first turn that put in two of its four plants.
const halfTurn = (all) =>
  transplanted('a', all.slice(0, 4), '2027-03-06', { completedTransplantPositions: all.slice(0, 2) });

test('plants a turn missed are shared among the turns left', () => {
  assert.deepEqual(counts(plan({ related: [halfTurn(positions())] })), [2, 5, 5]);
});

test('plants a turn missed go in together after the last turn', () => {
  const all = positions();
  const half = halfTurn(all);
  const rest = [transplanted('b', all.slice(4, 8), '2027-03-20'), transplanted('c', all.slice(8), '2027-04-03')];
  const missed = plan({ related: [half, ...rest] });
  assert.deepEqual(numbers(missed), [undefined]);
  assert.equal(missed.view.positionPlans.get('row-lettuce-all').available.length, 2);
});

test('a scheduled turn keeps its number and its day whatever its plants and its order', () => {
  const all = positions();
  const many = plan({ related: [scheduled('many', all.slice(0, 8), '2027-03-07')] });
  assert.deepEqual(numbers(many), [2, 3]);
  assert.deepEqual(counts(many), [8, 2, 2]);
  const second = scheduled('second', all.slice(8, 10), '2027-03-20');
  assert.deepEqual(numbers(plan({ related: [scheduled('many', all.slice(0, 8), '2027-03-07'), second] })), [3]);
  const late = plan({ related: [scheduled('late', all.slice(8), '2027-04-10')] });
  assert.deepEqual(numbers(late), [1, 2]);
  assert.deepEqual(days(late), ['2027-03-06', '2027-03-20', '2027-04-10']);
});

test('more or fewer turns share out only the plants not planted yet', () => {
  const done = transplanted('done', positions().slice(0, 4), '2027-03-06');
  const more = plan({ draft: garden(area({ succession: { turns: 5 } })), related: [done] });
  assert.deepEqual(counts(more), [4, 2, 2, 2, 2]);
  const fewer = plan({ draft: garden(area({ succession: { turns: 2 } })), related: [done] });
  assert.deepEqual(counts(fewer), [4, 8]);
  const once = plan({ draft: garden(area({ succession: undefined })), related: [done] });
  assert.deepEqual(numbers(once), [undefined]);
});

test('turns laid the other way take the plants across the area, also those left after a turn done', () => {
  const draft = garden(area({ succession: { turns: 3, turned: true } }));
  const { points } = model.transplantArea(draft, scope);
  const across = [...points].sort((a, b) => a.xCm - b.xCm || a.yCm - b.yCm).map(({ positionId }) => positionId);
  const parts = [across.slice(0, 4), across.slice(4, 8), across.slice(8)].map((plants) => plants.toSorted());
  assert.notDeepEqual(parts[0], positions().slice(0, 4).sort(), 'not the plants of turns along the area');
  const taken = (planned, turn) => planned.view.positionPlans.get(`row-lettuce-${turn}`).batch.positions.toSorted();
  const first = plan({ draft });
  assert.deepEqual([taken(first, 1), taken(first, 2), taken(first, 3)], parts);
  const next = plan({ draft, related: [transplanted('done', parts[0], '2027-03-06')] });
  assert.deepEqual([taken(next, 2), taken(next, 3)], parts.slice(1));
});

test('plants and days chosen for a turn move those of the turns after it', () => {
  const all = positions();
  const batch = { cropKey: 'lettuce', source: 'external', seedbedCount: 0, positions: all.slice(0, 6) };
  const planned = plan({ changes: { 1: { transplantBatch: batch, plannedDate: '2027-03-13' } } });
  assert.deepEqual(counts(planned), [6, 3, 3]);
  assert.deepEqual(days(planned), ['2027-03-13', '2027-03-27', '2027-04-10']);
  // The first turn can take plants the others have not been given by hand.
  assert.equal(planned.view.positionPlans.get('row-lettuce-1').available.length, 12);
});

test('every turn of a mixture has its crops, timed on their own', () => {
  const crops = [lettuce, basil].map((crop, index) => ({ id: `part-${index}`, crop, plantSpacingCm: 30 }));
  const mixed = area({ pattern: { kind: 'alternating', components: crops } });
  const planned = plan({ draft: garden(mixed, ['lettuce', 'basil']) });
  assert.deepEqual(numbers(planned), [1, 2, 3, 1, 2, 3]);
  const [lettuces, basils] = [...planned.view.turns.values()];
  assert.equal(lettuces.length, 3);
  assert.deepEqual(
    basils.map(({ timing }) => [timing.suggestedDay, timing.issue]),
    Array(3).fill([undefined, 'incompleteWindow']),
  );
});

test('turns past the season wait for the next one of the year', () => {
  const five = plan({ draft: garden(area({ succession: { turns: 5, intervalDays: 40 } })) });
  // Five weeks and more apart: the summer break falls between the third and the fourth.
  assert.deepEqual(days(five), ['2027-03-06', '2027-04-17', '2027-05-29', '2027-08-01', '2027-09-11']);
});

test('turns after the last season of the year have no day', () => {
  const seven = plan({ draft: garden(area({ succession: { turns: 7, intervalDays: 40 } })) });
  assert.deepEqual(days(seven).slice(5), [undefined, undefined]);
  assert.equal(listed(seven).at(-1).timing.issue, 'seasonOver');
});

test('without days between turns only the first has a day; those of the area come before the catalogue', () => {
  const unknown = plan({ data: catalogue([]) });
  assert.deepEqual(days(unknown), ['2027-03-06', undefined, undefined]);
  assert.equal(listed(unknown)[1].timing.issue, 'noTurnInterval');
  const own = plan({ draft: garden(area({ succession: { turns: 3, intervalDays: 7 } })), data: catalogue([]) });
  assert.deepEqual(days(own), ['2027-03-06', '2027-03-13', '2027-03-20']);
});

const season = { crops: [{ status: 'known', windows: [{ start: '2027-03-01', end: '2027-06-30' }] }], recommended: [] };

const after14 = (previous, values = {}) =>
  model
    .turnTimings(
      [
        { id: 'a', day: previous },
        { id: 'b', day: '' },
      ],
      { today, timing: season, intervalDays: 14, ...values },
    )
    .get('b');

test('a turn goes to the nearest weekend, or stays on its day when none is near enough or in season', () => {
  // Wednesday: the Saturday after and the Sunday before are as far.
  assert.equal(after14('2027-03-10').suggestedDay, '2027-03-27');
  assert.equal(after14('2027-03-08').suggestedDay, '2027-03-21', 'a Monday goes back to its Sunday');
  assert.deepEqual(after14('2027-03-10').recommended, [{ start: '2027-03-21', end: '2027-03-27' }]);
  assert.equal(after14('2027-03-08', { today: '2027-03-22' }).suggestedDay, '2027-03-27', 'never before today');
  assert.equal(after14('2027-06-15').suggestedDay, '2027-06-27', 'the season ends before the weekend after');
  assert.equal(after14('2027-03-06', { intervalDays: 2 }).suggestedDay, '2027-03-07');
  assert.equal(after14('2027-03-07', { intervalDays: 1 }).suggestedDay, '2027-03-08', 'two turns never share a day');
});

const unknown = { crops: [{ status: 'unknown', windows: [] }], recommended: [], issue: 'incompleteWindow' };

test('a crop with no calendar follows the days between turns alone', () => {
  assert.equal(after14('2027-01-02', { timing: unknown, today: '2027-01-03' }).suggestedDay, '2027-01-16');
  assert.equal(after14('', { timing: unknown }).issue, 'incompleteWindow');
});

test('a turn of a crop with no calendar names no regional window', () => {
  const turn = after14('2027-01-02', { timing: unknown, today: '2027-01-03' });
  assert.equal(turn.regional, undefined);
  assert.deepEqual(turn.recommended, [{ start: '2027-01-13', end: '2027-01-19' }]);
});
