import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import {
  crop,
  cropSnapshot,
  area,
  plan,
  bed,
  record,
  entry,
  window,
  references,
  plantCatalogue,
  input,
  codes,
  rotation,
} from '../../support/fixtures/advice.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const {
  suggest,
  depthReasons,
  sortCandidates,
  monthInWindow,
  groundHistory,
  seedbedWindow,
  summarizeSeedbed,
  setManualSowing,
  previewPlan,
  regionalGrowingWindow,
  recommendActivityTiming,
  moonPhaseOn,
  moonPhaseForDay,
  moonDirectionAtNoon,
  seedbedGrowingDays,
  combineReadiness,
  sowingWindowsForTransplant,
  transplantBatches,
  transplantReadiness,
} = await loadModule('tests/unit/advice/suggestion-modules.ts', 'suggestions');

after(cleanupModules);

test('month windows include boundaries, December wrap and disjoint periods', () => {
  for (const month of [10, 11, 12, 1, 2]) assert.equal(monthInWindow(month, 10, 2), true);
  for (const month of [3, 5, 9]) assert.equal(monthInWindow(month, 10, 2), false);
  assert.equal(monthInWindow(6, 6, 6), true);
  const result = suggest(
    input({
      date: '2026-06-01',
      references: references({ calendar_windows: [window(), window({ id: 'second', start_month: 6, end_month: 6 })] }),
    }),
  );
  assert.equal(result.candidates[0].season, 'now');
});

test('cultivar calendar replacements distinguish explicit empty entries from missing guidance', () => {
  const catalogue = input().catalogue;
  catalogue.cultivars = [{ ...crop('cultivar'), cropId: 'crop', borderDistanceCm: null, livingMulchEnabled: null }];
  const sown = area({ crop: { ...cropSnapshot(), cultivarId: 'cultivar', cultivarName: 'Cultivar' } });
  const result = suggest(
    input({
      catalogue,
      plan: plan(sown),
      references: references({ plant_calendar_entries: [entry(), entry({ id: 'override', cultivar_id: 'cultivar' })] }),
    }),
  );
  // Only the crop is offered, without the cultivar of the area.
  assert.deepEqual(
    result.candidates.map((candidate) => candidate.id),
    ['crop'],
  );
  assert.equal(result.candidates[0].season, 'now');
  assert.equal(
    suggest(input({ references: references({ plant_calendar_entries: [entry({ id: 'empty' })] }) })).candidates[0]
      .season,
    'unavailable',
  );
  assert.equal(
    suggest(input({ references: references({ plant_calendar_entries: [] }) })).candidates[0].season,
    'unknown',
  );
});

test('garden advice ignores seedbed windows even when direct sowing and transplant are also in season', () => {
  const candidate = suggest(
    input({ references: references({ plant_calendar_entries: [entry({ activity: 'seedbed_sowing' })] }) }),
  ).candidates[0];
  assert.equal(candidate.season, 'unknown');
  assert.ok(codes(candidate).includes('suggestions.seasonUnknown'));
  const activities = ['seedbed_sowing', 'direct_sowing', 'transplant'];
  const result = suggest(
    input({
      references: references({
        plant_calendar_entries: activities.map((activity) => entry({ id: activity, activity })),
        calendar_windows: activities.map((activity) => window({ calendar_entry_id: activity })),
      }),
    }),
  );
  assert.equal(result.candidates[0].season, 'now');
  assert.deepEqual(
    result.candidates[0].reasons
      .filter((reason) => reason.code === 'suggestions.inSeason')
      .map((reason) => reason.values.activity),
    ['direct_sowing', 'transplant'],
  );
  assert.equal(suggest(input({ date: '2026-07-01' })).candidates[0].season, 'outside');
});

test('seedbed advice uses only regional seedbed sowing windows and respects cultivar overrides', () => {
  const { location } = input();
  const activities = ['seedbed_sowing', 'direct_sowing', 'transplant'];
  const data = references({
    plant_calendar_entries: [
      ...activities.map((activity) => entry({ id: activity, activity })),
      entry({ id: 'cultivar-override', activity: 'seedbed_sowing', cultivar_id: 'cultivar' }),
    ],
    calendar_windows: activities.map((activity) => window({ calendar_entry_id: activity })),
  });
  const sowing = seedbedWindow(data, location, cropSnapshot(), 11);
  assert.equal(sowing.season, 'now');
  assert.deepEqual(
    sowing.active.map((row) => row.activity),
    ['seedbed_sowing'],
  );
  assert.equal(seedbedWindow(data, location, cropSnapshot(), 7).season, 'outside');
  assert.equal(seedbedWindow(data, location, { ...cropSnapshot(), cultivarId: 'cultivar' }, 11).season, 'unavailable');
  assert.equal(seedbedWindow(data, undefined, cropSnapshot(), 11).season, 'unknown');
});

test('linked areas sum their row counts by cultivar, and a manual sowing is kept or removed on its own', () => {
  const mixed = patternArea('in-row');
  const [first, second] = mixed.pattern.components;
  second.crop = { ...first.crop, cultivarId: 'cultivar', cultivarName: 'Cultivar', cultivarVersion: 1 };
  mixed.pattern.components.push({ ...first, id: 'repeated-crop' });
  const { pattern: _rows, ...ground } = area();
  const broadcast = {
    ...ground,
    id: 'broadcast',
    kind: 'broadcast',
    purpose: 'crop',
    xCm: 100,
    sowing: { kind: 'crop', crop: cropSnapshot() },
    density: 5,
    densityUnit: 'g_m2',
  };
  const chosen = bed({ widthCm: 200, lengthCm: 200, areaPlan: patternPlan(broadcast, mixed) });
  const link = { bedId: chosen.id, areaId: mixed.id, cropKey: first.crop.id, transplantOnly: true };
  const cultivarLink = { ...link, cropKey: first.crop.id + ':cultivar' };
  const state = setManualSowing({ links: [cultivarLink, link], manual: [] }, first.crop, 4);
  const results = summarizeSeedbed([chosen, { ...chosen, id: 'other' }], state, 'linked');
  const points = previewPlan(chosen.areaPlan, chosen).points;
  const counted = (item) => item.sources.reduce((total, source) => total + source.count, 0);
  assert.ok(points.length > 0);
  assert.equal(results.length, 2);
  assert.ok(results.every((item) => item.sources.length === 1 && item.sources[0].areaNumber === 2));
  assert.equal(
    counted(results.find((item) => !item.crop.cultivarId)),
    points.filter((point) => !point.crop.cultivarId).length,
  );
  assert.equal(
    counted(results.find((item) => item.crop.cultivarId)),
    points.filter((point) => point.crop.cultivarId).length,
  );
  assert.deepEqual(
    state.manual.map((entry) => [entry.crop.id, entry.seeds]),
    [[first.crop.id, 4]],
  );
  assert.deepEqual(setManualSowing(state, first.crop, 0).manual, []);
});

test('row fit, missing spacing, missing region and failed history remain explicit', () => {
  const tiny = area({ widthCm: 20 });
  assert.ok(codes(suggest(input({ plan: plan(tiny) })).candidates[0]).includes('suggestions.noFit'));
  const catalogue = input().catalogue;
  catalogue.crops[0].plantSpacingCm = null;
  catalogue.families[0].plantSpacingCm = null;
  assert.ok(codes(suggest(input({ catalogue })).candidates[0]).includes('suggestions.spacingUnknown'));
  const result = suggest(input({ location: undefined, history: null }));
  assert.equal(result.candidates[0].season, 'unknown');
  assert.ok(result.notices.location.some((r) => r.code === 'suggestions.regionMissing'));
  assert.equal(result.story, null, 'no history, so nothing is said of the ground');
});

test('ranking puts supported choices first, remains deterministic and cites matched rules', () => {
  const catalogue = input().catalogue;
  catalogue.crops.push(crop('better'));
  const data = references({
    plant_calendar_entries: [entry(), entry({ id: 'better-entry', crop_id: 'better' })],
    calendar_windows: [window(), window({ calendar_entry_id: 'better-entry' })],
    rotation_rules: [rotation({ current_family_id: null, current_crop_id: 'crop' })],
  });
  const history = groundHistory(
    [record('1', '2025-01-01', [bed({ areaPlan: plan(area({ crop: cropSnapshot('old', 'old-family') })) })])],
    '2026-11-18',
  );
  const result = suggest(input({ catalogue, references: data, history }));
  assert.equal(result.candidates[0].id, 'better');
  assert.deepEqual(suggest(input({ catalogue, references: data, history })), result);
  assert.deepEqual(result.candidates[1].reasons.find((r) => r.code === 'suggestions.rotationAvoid').sourceIds, [
    'rotation',
    '1',
  ]);
});

// Two candidates that differ only where a test says. The better one is named
// last, so it comes first only because of the rule under test.
const candidate = (label, values = {}) => ({
  id: label,
  category: 'planting',
  areaId: 'area',
  label,
  crops: [],
  reasons: [],
  season: 'outside',
  ...values,
});

const ranked = (...candidates) => {
  sortCandidates(candidates);
  return candidates.map((item) => item.label);
};

const good = (code) => ({ code });
const caution = { code: 'suggestions.companionCaution', caution: true };

test('a crop in season comes first, even with a caution', () => {
  const now = candidate('Zucchini', { season: 'now', reasons: [caution] });
  assert.deepEqual(ranked(candidate('Arugula', { season: 'unknown' }), now), ['Zucchini', 'Arugula']);
});

test('a crop without a caution comes before one with a caution, even one nearer its season', () => {
  const clear = candidate('Zucchini', { season: 'outside' });
  const cautioned = candidate('Arugula', { season: 'unknown', reasons: [caution] });
  assert.deepEqual(ranked(cautioned, clear), ['Zucchini', 'Arugula']);
});

test('out of season, a crop whose season is unknown comes before one whose season is past', () => {
  assert.deepEqual(ranked(candidate('Arugula', { season: 'outside' }), candidate('Zucchini', { season: 'unknown' })), [
    'Zucchini',
    'Arugula',
  ]);
});

test('a crop the rotation favours comes before one a companion favours', () => {
  const rotation = candidate('Zucchini', { reasons: [good('suggestions.rotationGood')] });
  const companion = candidate('Arugula', { reasons: [good('suggestions.companionGood')] });
  assert.deepEqual(ranked(companion, rotation), ['Zucchini', 'Arugula']);
});

test('a crop a companion favours comes before one with no companion', () => {
  const companion = candidate('Zucchini', { reasons: [good('suggestions.companionGood')] });
  assert.deepEqual(ranked(candidate('Arugula'), companion), ['Zucchini', 'Arugula']);
});

test('with missing history, a crop with unknown spacing still comes after one with known spacing', () => {
  const unknown = candidate('Arugula', { season: 'now', reasons: [{ code: 'suggestions.spacingUnknown' }] });
  const known = candidate('Zucchini', { season: 'now' });
  const candidates = [unknown, known];
  sortCandidates(candidates);
  assert.deepEqual(
    candidates.map((item) => item.label),
    ['Zucchini', 'Arugula'],
  );
});

test('candidates equal on every rule are ordered by name, then by id', () => {
  const candidates = [candidate('Basil', { id: 'c' }), candidate('Basil', { id: 'b' }), candidate('Arugula')];
  sortCandidates(candidates);
  assert.deepEqual(
    candidates.map((item) => item.id),
    ['Arugula', 'b', 'c'],
  );
});

test('a crop out of season carries the out-of-season reason as a caution', () => {
  const data = references({ calendar_windows: [window({ start_month: 4, end_month: 6 })] });
  const [crop] = suggest(input({ references: data })).candidates;
  assert.equal(crop.season, 'outside');
  assert.equal(crop.reasons.find((reason) => reason.code === 'suggestions.outSeason').caution, true);
});

test('an area where no row fits gives "does not fit"', () => {
  const narrow = area({ widthCm: 25, rowCount: null });
  const [crop] = suggest(input({ plan: plan(narrow) })).candidates;
  assert.ok(codes(crop).includes('suggestions.noFit'));
});

test('a crop whose own border distance does not fit the row gets "does not fit", unless the row sets its own', () => {
  const noFit = (selected, borderDistanceCm) => {
    const catalogue = input().catalogue;
    catalogue.crops[0].borderDistanceCm = borderDistanceCm;
    const [crop] = suggest(input({ catalogue, plan: plan(selected) })).candidates;
    return codes(crop).includes('suggestions.noFit');
  };
  const other = area({ crop: cropSnapshot('other') });
  assert.equal(noFit(other, 15), false, 'the border distance of the crop in the row fits');
  assert.equal(noFit(other, 50), true, 'two rows do not fit 50 cm from each border of 100 cm');
  const cleared = { ...other, clearancesCm: { top: 20, right: 20, bottom: 20, left: 20 } };
  assert.equal(noFit(cleared, 50), false, 'the row keeps its 20 cm, whatever the crop starts with');
});

// Reference tables that give the crop of the fixtures a depth as seed and another as plant.
function withDepths() {
  const depth = { crop_id: 'crop', cultivar_id: null, depth_cm: 2, notes: '', version: 1 };
  return references({
    plant_depths: [
      { ...depth, id: 'seed', planting_method: 'seed' },
      { ...depth, id: 'plant', planting_method: 'plant', depth_cm: 8 },
    ],
  });
}

test('the depth of a crop is a reason for each way of planting it', () => {
  assert.deepEqual(
    depthReasons(withDepths(), { id: 'crop', cultivarId: null }).map(({ code, values }) => [
      code,
      values.method,
      values.depth,
    ]),
    [
      ['suggestions.depth', 'seed', 2],
      ['suggestions.depth', 'plant', 8],
    ],
  );
});

test('bare ground asks for cover', () => {
  const bare = area({ crop: cropSnapshot() });
  assert.equal(suggest(input({ plan: plan(bare), references: withDepths() })).cover, true);
});

test('on ground sown broadcast, a crop with transplant windows only is offered in rows and not scattered', () => {
  const broadcast = area({
    kind: 'broadcast',
    sowing: { kind: 'crop', crop: cropSnapshot() },
    density: 10,
    densityUnit: 'g_m2',
  });
  const result = suggest(
    input({
      plan: plan(broadcast),
      references: references({ plant_calendar_entries: [entry({ activity: 'transplant', planting_method: 'plant' })] }),
    }),
  );
  const [candidate] = result.candidates;
  assert.equal(candidate.season, 'now');
  assert.equal(candidate.action.sowing, 'rows');
  assert.equal(candidate.scatter, undefined);
  assert.equal(candidate.planned, true);
});

test('activity ranges cross December and treat cultivar methods and missing guidance independently', () => {
  const { location } = input();
  const data = references({
    plant_calendar_entries: [
      entry(),
      entry({ id: 'transplant', activity: 'transplant' }),
      entry({ id: 'override', cultivar_id: 'cultivar' }),
    ],
    calendar_windows: [window(), window({ calendar_entry_id: 'transplant', start_month: 3, end_month: 4 })],
  });
  assert.deepEqual(
    regionalGrowingWindow({ references: data, location }, cropSnapshot(), 'direct_sowing', '2026-12-10').windows[0],
    {
      start: '2026-12-10',
      end: '2027-02-28',
    },
  );
  assert.deepEqual(
    regionalGrowingWindow({ references: data, location }, cropSnapshot(), 'transplant', '2026-12-10').windows[0],
    {
      start: '2027-03-01',
      end: '2027-04-30',
    },
  );
  assert.equal(
    regionalGrowingWindow({ references: data, location }, cropSnapshot(), 'seedbed_sowing', '2026-12-10').status,
    'unknown',
  );
  assert.equal(
    regionalGrowingWindow(
      { references: data, location },
      { ...cropSnapshot(), cultivarId: 'cultivar' },
      'direct_sowing',
      '2026-12-10',
    ).status,
    'unavailable',
  );
  assert.equal(
    regionalGrowingWindow({ references: data, location }, cropSnapshot(), 'direct_sowing', '2026-03-02').windows[0]
      .start,
    '2026-10-01',
  );
});

test('selected dates identify all eight lunar phases using the Rome calendar day', () => {
  const phases = {
    '2026-06-15': 'new',
    '2026-06-17': 'waxingCrescent',
    '2026-06-21': 'firstQuarter',
    '2026-06-29': 'waxingGibbous',
    '2026-06-30': 'full',
    '2026-07-01': 'waningGibbous',
    '2026-07-07': 'lastQuarter',
    '2026-07-08': 'waningCrescent',
  };
  for (const [day, phase] of Object.entries(phases)) assert.equal(moonPhaseForDay(day), phase);
  assert.equal(moonPhaseForDay('2026-02-31'), undefined);
  assert.equal(moonPhaseForDay('2036-01-01'), undefined);
});

test('Rome phase boundaries constrain dates and weekends only inside the first recommended stretch', () => {
  assert.equal(moonPhaseOn('2026-06-29'), undefined);
  assert.equal(moonPhaseOn('2026-06-30'), 'full');
  assert.equal(moonDirectionAtNoon('2026-06-29'), 'waxing');
  assert.equal(moonDirectionAtNoon('2026-06-30'), 'waning');
  assert.equal(moonDirectionAtNoon('2035-12-31') !== undefined, true);
  assert.equal(moonDirectionAtNoon('2036-01-01'), undefined);
  const { location } = input();
  const value = { ...cropSnapshot(), cultivarId: 'cultivar' };
  const data = references({
    plantCatalogue: plantCatalogue({
      crops: [{ id: 'crop', moonPreference: 'waxing' }],
      cultivars: [{ id: 'cultivar', cropId: 'crop', moonPreference: null }],
    }),
    calendar_windows: [window({ start_month: 6, end_month: 6 })],
  });
  const result = recommendActivityTiming(
    { references: data, location },
    { crops: [value], activity: 'direct_sowing', from: '2026-06-17' },
  );
  assert.equal(result.lunar, 'preferred');
  assert.deepEqual(result.regional, { start: '2026-06-17', end: '2026-06-30' });
  assert.deepEqual(result.recommended, [{ start: '2026-06-17', end: '2026-06-29' }]);
  assert.equal(result.suggestedDay, '2026-06-21');

  data.plantCatalogue.cultivars[0].moonPreference = 'waning';
  const override = recommendActivityTiming(
    { references: data, location },
    { crops: [value], activity: 'direct_sowing', from: '2026-06-17' },
  );
  assert.equal(override.suggestedDay, '2026-06-30', 'choose the midpoint when the stretch has no weekend');
  data.plantCatalogue.cultivars[0].moonPreference = 'any';
  assert.equal(
    recommendActivityTiming(
      { references: data, location },
      { crops: [value], activity: 'direct_sowing', from: '2026-06-17' },
    ).lunar,
    undefined,
  );
});

test('mixed activities show evidence gaps and fall back to regional days for phase conflicts', () => {
  const { location } = input();
  const data = references({
    plantCatalogue: plantCatalogue({
      crops: [
        { id: 'crop', moonPreference: 'waxing' },
        { id: 'other', moonPreference: 'waning' },
      ],
    }),
    plant_calendar_entries: [entry(), entry({ id: 'other', crop_id: 'other' })],
    calendar_windows: [
      window({ start_month: 6, end_month: 6 }),
      window({ calendar_entry_id: 'other', start_month: 6, end_month: 7 }),
    ],
  });
  const plants = [cropSnapshot(), cropSnapshot('other')];
  const recommend = (crops = plants, from = '2026-06-17') =>
    recommendActivityTiming({ references: data, location }, { crops, activity: 'direct_sowing', from });
  const both = recommend();
  assert.equal(both.lunar, 'conflict');
  assert.deepEqual(both.recommended, [both.regional]);
  assert.equal(both.suggestedDay, '2026-06-21');
  assert.equal(recommend([cropSnapshot()], '2026-06-30').lunar, 'noMatch');
  assert.equal(recommend([cropSnapshot()], '2036-06-17').lunar, 'unavailable');
  data.calendar_windows[1].start_month = 7;
  assert.equal(recommend().issue, 'noSharedWindow');
  const unknown = recommend([cropSnapshot(), cropSnapshot('missing')]);
  assert.equal(unknown.issue, 'incompleteWindow');
  assert.equal(unknown.crops[0].status, 'known');
  assert.equal(unknown.suggestedDay, undefined);
});

test('transplant readiness matches the exact cultivar and area and inherits or overrides the crop range', () => {
  const variety = { ...cropSnapshot(), cultivarId: 'runner' };
  const target = { bedId: 'bed', areaId: 'area' };
  const line = (cropSnapshot, sources, buffer = 0) => ({ crop: cropSnapshot, sources, buffer, planned: 5 });
  const sowing = (id, date, lines) => ({ id, date, title: id, lines });
  const data = references({
    plant_guidance: [
      {
        crop_id: 'crop',
        cultivar_id: null,
        seedbed_transplant_min_days: 42,
        seedbed_transplant_max_days: 56,
      },
    ],
  });
  const linked = [
    sowing('other-cultivar', '2026-03-20', [line({ ...variety, cultivarId: 'other' }, [target])]),
    sowing('crop-only', '2026-03-20', [line(cropSnapshot(), [target])]),
    sowing('other-bed', '2026-03-20', [line(variety, [{ ...target, bedId: 'east' }])]),
    sowing('unassigned', '2026-03-20', [line(variety, [], 5)]),
    sowing('exact', '2026-04-01', [line(variety, [target])]),
  ];
  const getBatches = (sowings = linked) =>
    transplantBatches([line(variety, [target])], sowings, data, { referencesLoaded: true });
  let [batch] = getBatches();
  assert.equal(batch.selected.id, 'exact');
  assert.deepEqual(batch.window, { start: '2026-05-13', end: '2026-05-27' });
  assert.equal(getBatches(linked.slice(0, 3)).length, 0);

  const unassigned = getBatches(linked.slice(0, 4));
  assert.deepEqual(
    unassigned[0].options.map((option) => option.id),
    ['unassigned'],
  );
  assert.equal(transplantReadiness(unassigned), undefined);

  data.plant_guidance.push({
    crop_id: 'crop',
    cultivar_id: 'runner',
    seedbed_transplant_min_days: 20,
    seedbed_transplant_max_days: 28,
  });
  assert.deepEqual(seedbedGrowingDays(data, 'crop', 'runner'), { minDays: 20, maxDays: 28 });
  assert.deepEqual(getBatches()[0].window, { start: '2026-04-21', end: '2026-04-29' });

  const withSecondBatch = [...linked, sowing('second', '', [line(variety, [target])])];
  [batch] = getBatches(withSecondBatch);
  assert.equal(batch.requiresSelection, true);
  assert.equal(batch.selected, undefined);
  data.plant_guidance = [];
  assert.equal(getBatches()[0].window, undefined);
  assert.deepEqual(transplantReadiness(getBatches()), { pending: true, windows: [] });
});

test('transplant recommendations intersect all seedbed windows with regional dates before using moon phases', () => {
  const { location } = input();
  const data = references({
    plantCatalogue: plantCatalogue({ crops: [{ id: 'crop', moonPreference: 'waxing' }, { id: 'other' }] }),
    plant_calendar_entries: [
      entry({ activity: 'transplant' }),
      entry({ id: 'other', crop_id: 'other', activity: 'transplant' }),
    ],
    calendar_windows: [
      window({ start_month: 6, end_month: 6 }),
      window({ calendar_entry_id: 'other', start_month: 6, end_month: 7 }),
    ],
  });
  const recommend = (windows, pending = false) =>
    recommendActivityTiming(
      { references: data, location },
      {
        crops: [cropSnapshot(), cropSnapshot('other')],
        activity: 'transplant',
        from: '2026-06-10',
        readiness: { windows, pending },
      },
    );
  const dates = [
    { start: '2026-06-18', end: '2026-07-02' },
    { start: '2026-06-16', end: '2026-06-28' },
  ];
  const overlap = recommend(dates);
  assert.deepEqual(overlap.regional, { start: '2026-06-10', end: '2026-06-30' });
  assert.deepEqual(overlap.recommended, [{ start: '2026-06-18', end: '2026-06-28' }]);

  const moonFallback = recommend([{ start: '2026-06-30', end: '2026-07-05' }]);
  assert.equal(moonFallback.lunar, 'noMatch');
  assert.deepEqual(moonFallback.recommended, [{ start: '2026-06-30', end: '2026-06-30' }]);
  assert.equal(recommend(dates, true).suggestedDay, undefined);
  assert.equal(recommend([...dates, { start: '2026-06-29', end: '2026-07-07' }]).issue, 'noReadinessOverlap');
  assert.equal(recommend([{ start: '2026-07-01', end: '2026-07-05' }]).issue, 'noReadinessOverlap');
});

test('seedbed sowing backdates crop and cultivar ranges before applying the regional window and moon preference', () => {
  const { location } = input();
  const variety = { ...cropSnapshot(), cultivarId: 'runner' };
  const data = references({
    plantCatalogue: plantCatalogue({ crops: [{ id: 'crop', moonPreference: 'waxing' }] }),
    plant_calendar_entries: [entry({ activity: 'seedbed_sowing' })],
    calendar_windows: [window({ start_month: 6, end_month: 6 })],
    plant_guidance: [
      { crop_id: 'crop', seedbed_transplant_min_days: 42, seedbed_transplant_max_days: 56 },
      {
        crop_id: 'crop',
        cultivar_id: 'runner',
        seedbed_transplant_min_days: 30,
        seedbed_transplant_max_days: 45,
      },
    ],
  });
  const lines = [cropSnapshot(), variety, variety, cropSnapshot('unknown')].map((cropSnapshot) => ({
    crop: cropSnapshot,
    planned: 5,
    buffer: 0,
    sources: [],
  }));
  const [crop, cultivar, missing] = sowingWindowsForTransplant('2026-07-25', lines, data);
  assert.deepEqual(crop.window, { start: '2026-05-30', end: '2026-06-13' });
  assert.deepEqual(cultivar.window, { start: '2026-06-10', end: '2026-06-25' });
  assert.equal(missing.issue, 'missingRange');
  const recommend = (from, constraint = cultivar) =>
    recommendActivityTiming(
      { references: data, location },
      { crops: [variety], activity: 'seedbed_sowing', from, readiness: combineReadiness([constraint]) },
    );
  assert.deepEqual(recommend('2026-06-18').recommended, [{ start: '2026-06-18', end: '2026-06-25' }]);
  assert.equal(recommend('2026-06-18').lunar, 'preferred');
  assert.equal(recommend('2026-06-26').issue, 'noReadinessOverlap');
  assert.equal(recommend('2026-06-18', missing).suggestedDay, undefined);
});
