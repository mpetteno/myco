import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';

const {
  replacePatternCrop,
  previewAreaPlan,
  suggest,
  monthInWindow,
  rotationAdvice,
  groundHistory,
  precedingCrops,
  subtract,
  seedbedWindow,
  summarizeSeedbed,
  setSeedbedLink,
  setManualSowing,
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

const crop = (id = 'crop', familyId = 'family') => ({
  id,
  familyId,
  name: id,
  notes: '',
  version: 1,
  plantSpacingCm: 20,
  rowSpacingCm: 30,
  borderDistanceCm: 15,
});

const plant = (id = 'crop', familyId = 'family') => ({
  id,
  familyId,
  name: id,
  familyName: familyId,
  typeVersion: 1,
  familyVersion: 1,
  plantSpacingCm: 20,
  rowSpacingCm: 30,
  borderDistanceCm: 15,
});

const bounds = { xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };

// A row of one crop; `plant` is shorthand for the crop of its pattern.
const area = ({ plant: crop = plant(), ...values } = {}) => ({
  ...bounds,
  id: 'area',
  name: '',
  purpose: 'crop',
  kind: 'rows',
  rowCount: 2,
  rowDirection: 'length',
  rowSpacingCm: 30,
  pattern: { kind: 'single', plant: crop, plantSpacingCm: 20 },
  mulch: [],
  ...values,
});

const plan = (...areas) => ({ version: 6, respectAreaSpacing: false, areas });
const bed = (values = {}) => ({ ...bounds, id: 'bed', name: 'Bed', areaPlan: plan(area()), ...values });

const event = (id, date, beds, values = {}) => ({
  id,
  date,
  order: Number(id),
  status: 'completed',
  kind: 'layout',
  document: { name: 'Garden', dimensions: { widthCm: 1000, lengthCm: 1000 }, beds },
  ...values,
});

const entry = (values = {}) => ({
  id: 'entry',
  version: 1,
  plant_type_id: 'crop',
  cultivar_id: null,
  calendar_profile_id: 'profile',
  activity: 'direct_sowing',
  planting_method: 'seed',
  notes: '',
  ...values,
});

const window = (values = {}) => ({
  id: 'window',
  version: 1,
  calendar_entry_id: 'entry',
  start_month: 10,
  end_month: 2,
  ...values,
});

const references = (values = {}) => ({
  plant_cultivars: [],
  plant_guidance: [],
  plant_depths: [],
  plant_types: [],
  plant_families: [],
  rotation_rules: [],
  mulch_categories: [],
  isAdmin: false,
  calendar_profiles: [{ id: 'profile', code: 'italy', name: 'Italy', version: 1 }],
  calendar_coverage: [
    { id: 'coverage', country_code: 'IT', region_code: 'IT-25', calendar_profile_id: 'profile', version: 1 },
  ],
  plant_calendar_entries: [entry()],
  calendar_windows: [window()],
  ...values,
});

const input = (values = {}) => ({
  bed: bed(),
  plan: plan(area()),
  selectedId: 'area',
  date: '2026-11-18',
  location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
  catalogue: {
    isAdmin: false,
    families: [{ ...crop('family'), id: 'family' }],
    plants: [crop()],
    cultivars: [],
    rules: [],
  },
  references: references(),
  mixtures: [],
  history: [],
  ...values,
});

const codes = (item) => item.reasons.map((r) => r.code);

const rotation = (values = {}) => ({
  id: 'rotation',
  version: 1,
  current_family_id: 'family',
  current_plant_type_id: null,
  previous_family_id: 'old-family',
  previous_plant_type_id: null,
  relationship: 'avoid_after',
  notes: '',
  ...values,
});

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
  catalogue.cultivars = [
    { ...crop('cultivar'), plantTypeId: 'crop', borderDistanceCm: null, livingMulchEnabled: null },
  ];
  const result = suggest(
    input({
      catalogue,
      references: references({ plant_calendar_entries: [entry(), entry({ id: 'override', cultivar_id: 'cultivar' })] }),
    }),
  );
  assert.equal(result.candidates.find((c) => c.id === 'crop').season, 'now');
  const cultivar = result.candidates.find((c) => c.id === 'cultivar:cultivar');
  assert.equal(cultivar.season, 'unavailable');
  assert.equal(cultivar.action, undefined);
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
  const sowing = seedbedWindow(data, location, plant(), 11);
  assert.equal(sowing.season, 'now');
  assert.deepEqual(
    sowing.active.map((row) => row.activity),
    ['seedbed_sowing'],
  );
  assert.equal(seedbedWindow(data, location, plant(), 7).season, 'outside');
  assert.equal(seedbedWindow(data, location, { ...plant(), cultivarId: 'cultivar' }, 11).season, 'unavailable');
  assert.equal(seedbedWindow(data, undefined, plant(), 11).season, 'unknown');
});

test('draft seedbeds sum marked row counts by cultivar and keep manual seeds when a source disappears', () => {
  const mixed = patternArea('in-row');
  const [first, second] = mixed.pattern.entries;
  second.plant = { ...first.plant, cultivarId: 'cultivar', cultivarName: 'Cultivar', cultivarVersion: 1 };
  mixed.pattern.entries.push({ ...first, id: 'repeated-crop' });
  const { pattern: _rows, ...ground } = area();
  const broadcast = {
    ...ground,
    id: 'broadcast',
    kind: 'broadcast',
    purpose: 'crop',
    xCm: 100,
    sowing: { kind: 'crop', plant: plant() },
    density: 5,
    densityUnit: 'g_m2',
  };
  const chosen = bed({ widthCm: 200, lengthCm: 200, areaPlan: patternPlan(broadcast, mixed) });
  const link = { bedId: chosen.id, areaId: mixed.id, cropKey: first.plant.id };
  const cultivarLink = { ...link, cropKey: first.plant.id + ':cultivar' };
  const state = setManualSowing(setSeedbedLink({ links: [cultivarLink], manual: [] }, link, true), first.plant, 4);
  assert.equal(setSeedbedLink(state, link, true), state);
  const results = summarizeSeedbed([chosen, { ...chosen, id: 'other' }], state);
  const points = previewAreaPlan(chosen.areaPlan, chosen).points;
  assert.ok(points.length > 0);
  assert.equal(results.length, 2);
  assert.ok(results.every((item) => item.sources.length === 1 && item.sources[0].areaNumber === 2));
  assert.equal(
    results.find((item) => !item.plant.cultivarId).linked,
    points.filter((point) => !point.plant.cultivarId).length,
  );
  assert.equal(
    results.find((item) => item.plant.cultivarId).linked,
    points.filter((point) => point.plant.cultivarId).length,
  );
  assert.deepEqual(
    summarizeSeedbed([], state).map((item) => [item.linked, item.manual]),
    [[0, 4]],
  );
  assert.equal(summarizeSeedbed([chosen], setManualSowing(state, first.plant, 0))[0].manual, 0);
});

test('history follows physical ground through IDs, moves and replacement beds, with edge contact excluded', () => {
  const events = [
    event('1', '2025-01-01', [bed({ id: 'old', xCm: 100 })]),
    event('2', '2025-06-01', []),
    event('3', '2027-01-01', [bed({ xCm: 100, areaPlan: plan(area({ plant: plant('future') })) })]),
  ];
  const observations = groundHistory(events, '2026-11-18');
  assert.equal(observations.length, 1);
  assert.equal(observations[0].xCm, 100);
  assert.equal(observations[0].endedAt, '2025-06-01');
  assert.equal(precedingCrops(observations, { ...bounds, xCm: 100 }).crops[0].observation.plant.id, 'crop');
  assert.equal(precedingCrops(observations, { ...bounds, xCm: 200 }).crops.length, 0);
  assert.equal(precedingCrops(observations, bounds).unknownArea, 10000);
});

test('unchanged checkpoints extend one observation, including area recreation', () => {
  const observations = groundHistory(
    [
      event('1', '2025-01-01', [bed()]),
      event('2', '2025-02-01', [bed({ id: 'replacement', areaPlan: plan(area({ id: 'new-area' })) })]),
    ],
    '2026-11-18',
  );
  assert.equal(observations.length, 1);
  assert.equal(observations[0].since, '2025-01-01');
  assert.equal(observations[0].lastDate, '2025-02-01');
  assert.equal(observations[0].eventId, '2');
});

test('splits and partial overlap retain the latest predecessor on each ground portion', () => {
  const observations = groundHistory(
    [
      event('1', '2025-01-01', [bed()]),
      event('2', '2025-02-01', [bed({ areaPlan: plan(area({ widthCm: 50, plant: plant('new') })) })]),
    ],
    '2026-11-18',
  );
  const result = precedingCrops(observations, bounds);
  assert.equal(result.unknownArea, 0);
  assert.deepEqual(
    result.crops.map((c) => [c.observation.plant.id, c.overlap]),
    [
      ['new', 5000],
      ['crop', 5000],
    ],
  );
  assert.equal(
    subtract(bounds, { ...bounds, xCm: 25, yCm: 25, widthCm: 50, lengthCm: 50 }).reduce(
      (s, r) => s + r.widthCm * r.lengthCm,
      0,
    ),
    7500,
  );
});

test('same-day event ordering and planned exclusion retain saved crop identity', () => {
  const observations = groundHistory(
    [
      event('2', '2025-01-01', [bed({ areaPlan: plan(area({ plant: plant('new') })) })]),
      event('1', '2025-01-01', [bed()]),
      event('3', '2025-02-01', [], { status: 'planned' }),
    ],
    '2026-11-18',
  );
  assert.equal(precedingCrops(observations, bounds).crops[0].observation.plant.id, 'new');
  assert.equal(observations.find((o) => o.plant.id === 'crop').endedAt, '2025-01-01');
});

test('rotation rules are directional, prefer cultivar specificity, and resolve ties to caution', () => {
  const current = { ...plant(), cultivarId: 'cultivar' },
    previous = plant('old', 'old-family');
  const broad = rotation(),
    specific = rotation({
      id: 'specific',
      current_family_id: null,
      current_cultivar_id: 'cultivar',
      relationship: 'favourable_after',
    });
  assert.equal(rotationAdvice(current, previous, [broad, specific]).relationship, 'favourable_after');
  assert.equal(
    rotationAdvice(current, previous, [specific, { ...specific, id: 'tie', relationship: 'avoid_after' }]).relationship,
    'avoid_after',
  );
  assert.equal(rotationAdvice(previous, current, [broad]).relationship, 'unknown');
});

test('rotation intervals use removal upper bounds and never invent removal of ongoing crops', () => {
  const data = references({
    plant_guidance: [{ id: 'care', version: 1, plant_type_id: 'crop', cultivar_id: null, rotation_years: 2 }],
  });
  const history = groundHistory([event('1', '2020-01-01', [bed()]), event('2', '2025-01-01', [])], '2026-11-18');
  assert.ok(
    codes(suggest(input({ references: data, history })).candidates[0]).includes('suggestions.rotationInterval'),
  );
  assert.ok(
    !codes(suggest(input({ references: data, history, date: '2027-01-01' })).candidates[0]).includes(
      'suggestions.rotationInterval',
    ),
  );
  const ongoing = groundHistory([event('1', '2020-01-01', [bed()])], '2030-01-01');
  const result = suggest(input({ references: data, history: ongoing, date: '2030-01-01' }));
  assert.equal(
    result.candidates[0].reasons.find((r) => r.code === 'suggestions.rotationInterval').values.date,
    '2020-01-01',
  );
  assert.ok(result.notices.some((r) => r.code === 'suggestions.ongoing'));
});

test('mixtures evaluate every component and preserve all predecessors observed together', () => {
  const catalogue = input().catalogue;
  catalogue.plants.push(crop('other'));
  const mixtures = [
    {
      id: 'mix',
      name: 'Mix',
      version: 1,
      notes: '',
      components: [
        { plantTypeId: 'crop', cultivarId: null, percentage: 50 },
        { plantTypeId: 'other', cultivarId: null, percentage: 50 },
      ],
    },
  ];
  const data = references({
    plant_calendar_entries: [entry(), entry({ id: 'other-entry', plant_type_id: 'other' })],
    calendar_windows: [window(), window({ calendar_entry_id: 'other-entry', start_month: 3, end_month: 4 })],
  });
  const mixture = suggest(input({ catalogue, references: data, mixtures })).candidates.find(
    (c) => c.category === 'green_manure',
  );
  assert.equal(mixture.season, 'outside');
  assert.ok(codes(mixture).includes('suggestions.outSeason'));
  assert.ok(codes(mixture).includes('suggestions.density'));
  const mixtureArea = area({
    purpose: 'green_manure',
    kind: 'broadcast',
    density: 10,
    densityUnit: 'g_m2',
    sowing: {
      kind: 'mixture',
      mixture: {
        ...mixtures[0],
        components: [
          { plant: plant(), percentage: 50 },
          { plant: plant('other'), percentage: 50 },
        ],
      },
    },
  });
  const observations = groundHistory([event('1', '2025-01-01', [bed({ areaPlan: plan(mixtureArea) })])], '2026-11-18');
  assert.equal(precedingCrops(observations, bounds).crops.length, 2);
});

test('companion advice uses the last recorded broadcast neighbors and excludes the crop on the target ground', () => {
  const catalogue = input().catalogue;
  catalogue.plants.push(crop('other'));
  catalogue.rules = [
    {
      id: 'caution',
      version: 1,
      first: { kind: 'plant', id: 'crop' },
      second: { kind: 'plant', id: 'other' },
      relationship: 'caution',
      notes: 'Rule',
    },
  ];
  const wideBed = bed({ widthCm: 200 });
  const neighbor = area({
    id: 'neighbor',
    xCm: 100,
    kind: 'broadcast',
    density: 10,
    densityUnit: 'g_m2',
    sowing: { kind: 'crop', plant: plant('other') },
  });
  const mixture = {
    ...neighbor,
    purpose: 'green_manure',
    sowing: {
      kind: 'mixture',
      mixture: {
        id: 'mix',
        name: 'Mix',
        version: 1,
        components: [
          { plant: plant('other'), percentage: 50 },
          { plant: plant('third'), percentage: 50 },
        ],
      },
    },
  };
  const draftWithNeighbor = plan(area(), neighbor);
  const draftWithoutNeighbor = plan(area());
  const recordedTarget = area({ plant: plant('other') });
  const record = (id, date, layout) => event(id, date, [{ ...wideBed, areaPlan: layout }]);

  for (const recordedNeighbor of [neighbor, mixture]) {
    const recorded = record('1', '2026-01-01', plan(recordedTarget, recordedNeighbor));
    const history = groundHistory([recorded], '2026-11-18');
    const before = suggest(input({ catalogue, bed: wideBed, plan: draftWithNeighbor, history }));
    const after = suggest(input({ catalogue, bed: wideBed, plan: draftWithoutNeighbor, history }));
    assert.deepEqual(after.candidates, before.candidates);
    assert.deepEqual(
      after.candidates[0].reasons
        .filter((reason) => reason.code === 'suggestions.companionCaution')
        .map((reason) => reason.values.plant),
      ['other'],
    );

    const newer = record('2', '2026-10-01', plan(recordedTarget));
    const updatedHistory = groundHistory([recorded, newer], '2026-11-18');
    const updated = suggest(input({ catalogue, bed: wideBed, plan: draftWithNeighbor, history: updatedHistory }));
    assert.ok(!codes(updated.candidates[0]).includes('suggestions.companionCaution'));
  }
});

test('row fit, missing spacing, missing region and failed history remain explicit', () => {
  const tiny = area({ widthCm: 20 });
  assert.ok(codes(suggest(input({ plan: plan(tiny) })).candidates[0]).includes('suggestions.noFit'));
  const catalogue = input().catalogue;
  catalogue.plants[0].plantSpacingCm = null;
  catalogue.families[0].plantSpacingCm = null;
  assert.ok(codes(suggest(input({ catalogue })).candidates[0]).includes('suggestions.spacingUnknown'));
  const result = suggest(input({ location: undefined, history: null }));
  assert.equal(result.candidates[0].season, 'unknown');
  assert.ok(result.notices.some((r) => r.code === 'suggestions.regionMissing'));
  assert.ok(!result.notices.some((r) => r.code === 'suggestions.partialHistory'));
});

test('ranking puts supported choices first, remains deterministic and cites matched rules', () => {
  const catalogue = input().catalogue;
  catalogue.plants.push(crop('better'));
  const data = references({
    plant_calendar_entries: [entry(), entry({ id: 'better-entry', plant_type_id: 'better' })],
    calendar_windows: [window(), window({ calendar_entry_id: 'better-entry' })],
    rotation_rules: [rotation({ current_family_id: null, current_plant_type_id: 'crop' })],
  });
  const history = groundHistory(
    [event('1', '2025-01-01', [bed({ areaPlan: plan(area({ plant: plant('old', 'old-family') })) })])],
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

test('care inheritance preserves false overrides and harvest advice never establishes ripeness', () => {
  const selected = area({ plant: { ...plant(), cultivarId: 'cultivar', cultivarName: 'Cultivar' } });
  const data = references({
    plant_guidance: [
      {
        id: 'base',
        version: 1,
        plant_type_id: 'crop',
        cultivar_id: null,
        monthly_feed: true,
        watering_notes: 'Check soil',
      },
      {
        id: 'override',
        version: 1,
        plant_type_id: 'crop',
        cultivar_id: 'cultivar',
        monthly_feed: false,
        watering_notes: null,
      },
    ],
    plant_calendar_entries: [entry({ activity: 'harvest' })],
    plant_depths: [
      {
        id: 'depth',
        plant_type_id: 'crop',
        cultivar_id: null,
        planting_method: 'seed',
        depth_cm: 2,
        notes: '',
        version: 1,
      },
    ],
  });
  const result = suggest(input({ plan: plan(selected), references: data }));
  assert.equal(result.care[0].guidance.monthly_feed, false);
  assert.equal(result.care[0].guidance.watering_notes, 'Check soil');
  assert.ok(codes(result.care[0]).includes('suggestions.harvest'));
  assert.ok(codes(result.care[0]).includes('suggestions.depth'));
  assert.equal(result.cover, true);
});

test('broadcast choices do not turn transplant-only windows into direct-sowing advice', () => {
  const broadcast = area({
    kind: 'broadcast',
    sowing: { kind: 'crop', plant: plant() },
    density: 10,
    densityUnit: 'g_m2',
  });
  const result = suggest(
    input({
      plan: plan(broadcast),
      references: references({ plant_calendar_entries: [entry({ activity: 'transplant', planting_method: 'plant' })] }),
    }),
  );
  assert.equal(result.candidates[0].season, 'unknown');
  assert.ok(!codes(result.candidates[0]).includes('suggestions.inSeason'));
});

test('draft living mulch does not add companion warnings, but proposed mixture components are checked together', () => {
  const catalogue = input().catalogue;
  catalogue.plants.push(crop('other'));
  catalogue.rules = [
    {
      id: 'caution',
      version: 1,
      first: { kind: 'plant', id: 'crop' },
      second: { kind: 'plant', id: 'other' },
      relationship: 'caution',
      notes: 'Rule',
    },
  ];
  const selected = area({ mulch: [{ id: 'layer', material: { plantTypeId: 'other' } }] });
  const mixtures = [
    {
      id: 'mix',
      name: 'Mix',
      version: 1,
      notes: '',
      components: [
        { plantTypeId: 'crop', cultivarId: null, percentage: 50 },
        { plantTypeId: 'other', cultivarId: null, percentage: 50 },
      ],
    },
  ];
  const before = suggest(input({ catalogue, mixtures }));
  const after = suggest(input({ catalogue, mixtures, plan: plan(selected) }));
  assert.deepEqual(after.candidates, before.candidates);
  assert.ok(!codes(after.current).includes('suggestions.companionCaution'));
  assert.ok(
    codes(after.candidates.find((candidate) => candidate.category === 'green_manure')).includes(
      'suggestions.companionCaution',
    ),
  );
});

test('same-family rotation is an automatic fallback for crops and cultivars, with no stored-rule mutation', () => {
  const current = { ...plant(), cultivarId: 'current-variety' },
    previous = { ...plant('other'), cultivarId: 'previous-variety' };
  const rules = [],
    before = structuredClone([current, previous, rules]);
  assert.deepEqual(rotationAdvice(current, previous, rules), {
    rules: [],
    relationship: 'avoid_after',
    automatic: true,
  });
  assert.equal(rotationAdvice(current, plant('other', 'different-family'), rules).relationship, 'unknown');
  assert.equal(
    rotationAdvice({ ...current, familyId: '' }, { ...previous, familyId: '' }, rules).relationship,
    'unknown',
  );
  assert.deepEqual([current, previous, rules], before);
});

test('explicit family, crop and cultivar exceptions override the automatic fallback while caution still wins specificity ties', () => {
  const current = { ...plant(), cultivarId: 'current-variety' },
    previous = { ...plant('old'), cultivarId: 'old-variety' };
  const broad = rotation({ previous_family_id: 'family', relationship: 'favourable_after' });
  assert.equal(rotationAdvice(current, previous, [broad]).relationship, 'favourable_after');
  assert.equal(rotationAdvice(current, previous, [broad]).automatic, false);
  const cropRule = rotation({
    id: 'crop-exception',
    current_family_id: null,
    current_plant_type_id: 'crop',
    previous_family_id: null,
    previous_plant_type_id: 'old',
    relationship: 'favourable_after',
  });
  const cultivarRule = {
    ...cropRule,
    id: 'cultivar-exception',
    current_plant_type_id: null,
    current_cultivar_id: 'current-variety',
    previous_plant_type_id: null,
    previous_cultivar_id: 'old-variety',
  };
  const avoid = rotation({ previous_family_id: 'family' });
  for (const exception of [cropRule, cultivarRule]) {
    const result = rotationAdvice(current, previous, [avoid, exception]);
    assert.equal(result.relationship, 'favourable_after');
    assert.deepEqual(result.rules, [exception]);
    assert.equal(result.automatic, false);
    assert.equal(
      rotationAdvice(current, previous, [exception, { ...exception, id: 'tie', relationship: 'avoid_after' }])
        .relationship,
      'avoid_after',
    );
  }
  assert.equal(rotationAdvice(previous, current, [cropRule]).automatic, true, 'directional exceptions do not reverse');
});

test('automatic family advice uses recorded ground evidence, works without reference data and leaves history intact', () => {
  const history = groundHistory(
    [event('1', '2025-01-01', [bed({ areaPlan: plan(area({ plant: plant('old') })) })])],
    '2026-11-18',
  );
  const before = structuredClone(history);
  for (const data of [references(), null]) {
    const candidate = suggest(input({ history, references: data })).candidates[0];
    const reasons = candidate.reasons.filter((r) => r.code === 'suggestions.rotationFamily');
    assert.equal(reasons.length, 1);
    assert.equal(reasons[0].caution, true);
    assert.deepEqual(reasons[0].sourceIds, ['1']);
    assert.equal(reasons[0].values.plant, 'old');
    assert.equal(reasons[0].values.family, 'family');
  }
  assert.deepEqual(history, before);
  const distant = history.map((o) => ({ ...o, xCm: 100 }));
  assert.ok(!codes(suggest(input({ history: distant })).candidates[0]).includes('suggestions.rotationFamily'));
  assert.ok(!codes(suggest(input({ history: null })).candidates[0]).includes('suggestions.rotationFamily'));
});

test('interval warnings replace duplicate automatic warnings, while explicit exceptions retain independent interval warnings', () => {
  const history = groundHistory(
    [event('1', '2025-01-01', [bed({ areaPlan: plan(area({ plant: plant('old') })) })])],
    '2026-11-18',
  );
  const data = references({
    plant_guidance: [{ id: 'care', version: 1, plant_type_id: 'crop', cultivar_id: null, rotation_years: 3 }],
  });
  const candidate = suggest(input({ history, references: data })).candidates[0];
  assert.equal(candidate.reasons.filter((r) => r.code === 'suggestions.rotationInterval').length, 1);
  assert.ok(!codes(candidate).includes('suggestions.rotationFamily'));
  const interval = candidate.reasons.find((r) => r.code === 'suggestions.rotationInterval');
  assert.equal(interval.values.years, 3);
  assert.deepEqual(interval.sourceIds, ['1']);
  data.rotation_rules = [
    rotation({
      current_family_id: null,
      current_plant_type_id: 'crop',
      previous_family_id: null,
      previous_plant_type_id: 'old',
      relationship: 'favourable_after',
      notes: 'Explicit exception',
    }),
  ];
  const exception = suggest(input({ history, references: data })).candidates[0];
  assert.ok(codes(exception).includes('suggestions.rotationGood'));
  assert.ok(codes(exception).includes('suggestions.rotationInterval'));
  assert.ok(!codes(exception).includes('suggestions.rotationFamily'));
  assert.ok(!codes(exception).includes('suggestions.rotationAvoid'));
});

test('family fallback is reflected in candidate ranking and each green-manure component without changing saved snapshots', () => {
  const catalogue = input().catalogue;
  catalogue.plants.push(crop('unrelated', 'other-family'));
  catalogue.families.push(
    { id: 'other-family', name: 'Other family', version: 1 },
    { id: 'new-family', name: 'New family', version: 1 },
  );
  const history = groundHistory(
    [event('1', '2025-01-01', [bed({ areaPlan: plan(area({ plant: plant('old') })) })])],
    '2026-11-18',
  );
  const mixtures = [
    {
      id: 'mix',
      name: 'Mix',
      version: 1,
      notes: '',
      components: [
        { plantTypeId: 'crop', cultivarId: null, percentage: 50 },
        { plantTypeId: 'unrelated', cultivarId: null, percentage: 50 },
      ],
    },
  ];
  const data = references({
    plant_calendar_entries: [entry(), entry({ id: 'unrelated-entry', plant_type_id: 'unrelated' })],
    calendar_windows: [window(), window({ id: 'unrelated-window', calendar_entry_id: 'unrelated-entry' })],
  });
  const result = suggest(input({ history, catalogue, mixtures, references: data }));
  assert.equal(result.candidates[0].id, 'unrelated');
  assert.equal(
    result.candidates.find((c) => c.id === 'mixture:mix').reasons.filter((r) => r.code === 'suggestions.rotationFamily')
      .length,
    1,
  );
  const savedFamily = history[0].plant.familyId;
  catalogue.plants[0].familyId = 'new-family';
  assert.ok(
    !codes(suggest(input({ history, catalogue })).candidates.find((c) => c.id === 'crop')).includes(
      'suggestions.rotationFamily',
    ),
  );
  assert.equal(history[0].plant.familyId, savedFamily);
});

const mixedInput = (kind = 'alternating', values = {}) => {
  const selected = patternArea(kind, { id: 'area' }),
    next = plan(selected);
  next.version = 6;
  const options = input({
    bed: bed({ lengthCm: 200 }),
    plan: next,
    selectedId: 'area',
    catalogue: {
      isAdmin: false,
      families: [{ ...crop('family-a'), id: 'family-a' }],
      plants: [crop('new', 'family-a')],
      rules: [],
    },
    ...values,
  });
  return options;
};

test('mixed suggestions target one stable entry and retain all configuration and point coordinates', () => {
  for (const kind of ['alternating', 'in-row']) {
    const options = mixedInput(kind),
      selected = options.plan.areas[0],
      component = selected.pattern.entries[1];
    options.componentId = component.id;
    const original = structuredClone(options.plan),
      suggestion = suggest(options).candidates.find((candidate) => candidate.id === 'new');
    assert.equal(suggestion.action.componentId, component.id);
    assert.equal(suggestion.action.planKey, JSON.stringify(original));
    const result = replacePatternCrop(options.plan, options.bed, {
      areaId: 'area',
      componentId: component.id,
      plant: suggestion.plants[0],
    });
    assert.equal(result.issue, undefined);
    const expected = structuredClone(original);
    expected.areas[0].pattern.entries[1].plant = suggestion.plants[0];
    assert.deepEqual(result.plan, expected);
    assert.deepEqual(options.plan, original);
    const coordinates = (preview) =>
      preview.points.map(({ xCm, yCm, rowIndex, componentId }) => ({ xCm, yCm, rowIndex, componentId }));
    assert.deepEqual(coordinates(result.preview), coordinates(previewAreaPlan(original, options.bed)));
    assert.equal(result.plan.areas[0].pattern.entries[1].plantSpacingCm, component.plantSpacingCm);
  }
});

test('mixed replacements use recorded companions outside the selected entry as draft crops change', () => {
  const options = mixedInput();
  options.componentId = 'b';
  const recordedPlan = structuredClone(options.plan);
  const recordedNeighbor = recordedPlan.areas[0].pattern.entries[0].plant;
  options.catalogue.rules = [
    {
      id: 'recorded-neighbor',
      version: 1,
      first: { kind: 'plant', id: 'new' },
      second: { kind: 'plant', id: recordedNeighbor.id },
      relationship: 'caution',
      notes: 'Recorded neighbor',
    },
  ];
  options.mixtures = [
    { id: 'mix', name: 'Mix', version: 1, components: [{ plantTypeId: 'new', cultivarId: null, percentage: 100 }] },
  ];
  const history = groundHistory([event('1', '2026-01-01', [{ ...options.bed, areaPlan: recordedPlan }])], options.date);
  assert.ok(!codes(suggest(options).candidates[0]).includes('suggestions.companionCaution'));

  const before = suggest({ ...options, history });
  const editedPlan = structuredClone(options.plan);
  editedPlan.areas[0].pattern.entries[0].plant = plant('draft-only', recordedNeighbor.familyId);
  const after = suggest({ ...options, history, plan: editedPlan });
  for (const result of [before, after]) {
    assert.equal(result.candidates[0].action.componentId, 'b');
    assert.ok(result.candidates.every((candidate) => candidate.category !== 'green_manure'));
    assert.deepEqual(
      result.candidates[0].reasons.find((reason) => reason.code === 'suggestions.companionCaution').sourceIds,
      ['recorded-neighbor'],
    );
  }
  assert.deepEqual(after.candidates[0].reasons, before.candidates[0].reasons);
});

test('rotation advice and evidence percentages use only the ground of the selected entry, in either orientation', () => {
  for (const rowDirection of ['length', 'width']) {
    const options = mixedInput();
    options.componentId = 'b';
    options.plan.areas[0].rowDirection = rowDirection;
    if (rowDirection === 'width') {
      options.plan.areas[0].widthCm = 200;
      options.plan.areas[0].lengthCm = 100;
      options.bed = { ...options.bed, widthCm: 200, lengthCm: 100 };
    }
    const regions = previewAreaPlan(options.plan, options.bed).regions;
    options.history = regions.map((region) => ({
      ...region,
      plant: plant(region.componentId === 'a' ? 'outside' : 'inside', 'family-a'),
      since: '2025-01-01',
      lastDate: '2025-01-01',
      endedAt: '2025-02-01',
      eventId: region.componentId,
      order: 1,
    }));
    const result = suggest(options),
      rotation = result.candidates[0].reasons.filter((reason) => reason.code === 'suggestions.rotationFamily');
    assert.deepEqual(
      rotation.map((reason) => reason.sourceIds),
      [['b']],
    );
    const evidence = result.notices.filter((reason) => reason.code === 'suggestions.componentHistoryEvidence');
    assert.equal(evidence.length, 1);
    assert.equal(evidence[0].values.percent, 100);
    assert.equal(evidence[0].values.plant, 'inside');
  }
});

test('repeated alternating entries use disjoint strips and affect only the selected occurrence', () => {
  const options = mixedInput('alternating'),
    area = options.plan.areas[0];
  area.rowCount = 3;
  area.pattern.entries = [
    area.pattern.entries[0],
    { ...structuredClone(area.pattern.entries[0]), id: 'second-a' },
    area.pattern.entries[1],
  ];
  options.componentId = 'second-a';
  const regions = previewAreaPlan(options.plan, options.bed).regions;
  options.history = regions.map((region) => ({
    ...region,
    plant: plant(region.componentId, 'family-a'),
    since: '2025-01-01',
    lastDate: '2025-01-01',
    endedAt: '2025-02-01',
    eventId: region.componentId,
    order: 1,
  }));
  const suggestion = suggest(options).candidates[0];
  assert.equal(suggestion.action.componentId, 'second-a');
  assert.deepEqual(
    suggestion.reasons
      .filter((reason) => reason.code === 'suggestions.rotationFamily')
      .map((reason) => reason.sourceIds),
    [['second-a']],
  );
  const result = replacePatternCrop(options.plan, options.bed, {
    areaId: 'area',
    componentId: 'second-a',
    plant: suggestion.plants[0],
  });
  assert.equal(result.plan.areas[0].pattern.entries[0].plant.id, 'crop-a');
  assert.equal(result.plan.areas[0].pattern.entries[1].plant.id, 'new');
  area.pattern.entries = [area.pattern.entries[0], area.pattern.entries[2]];
  area.rowCount = 5;
  options.componentId = 'a';
  options.history = [
    {
      ...bounds,
      widthCm: 100,
      lengthCm: 200,
      plant: plant('old', 'family-a'),
      since: '2025-01-01',
      lastDate: '2025-01-01',
      endedAt: '2025-02-01',
      eventId: 'all-ground',
      order: 1,
    },
  ];
  const evidence = suggest(options).notices.filter((reason) => reason.code === 'suggestions.componentHistoryEvidence');
  assert.equal(evidence.length, 1);
  assert.equal(evidence[0].values.percent, 100);
});

test('incomplete patterns, missing targets, invalid references and geometry-changing crops have no Apply action', () => {
  const options = mixedInput(),
    original = structuredClone(options.plan);
  assert.equal(
    replacePatternCrop(options.plan, options.bed, { areaId: 'area', componentId: 'missing', plant: plant('new') })
      .issue,
    'suggestions.componentMissing',
  );
  options.componentId = 'missing';
  assert.equal(suggest(options).candidates.length, 0);
  options.componentId = 'a';
  options.plan.areas[0].rowSpacingCm = 0;
  assert.equal(suggest(options).candidates[0].action, undefined);
  assert.ok(suggest(options).notices.some((reason) => reason.code === 'suggestions.patternIncomplete'));
  options.plan = original;
  options.plan.areas[0].clearancesCm = { left: 20 };
  options.catalogue.plants[0].borderDistanceCm = 25;
  let candidate = suggest(options).candidates[0];
  assert.equal(candidate.action, undefined);
  assert.ok(codes(candidate).includes('suggestions.patternInvalid'));
  delete options.plan.areas[0].clearancesCm;
  options.catalogue.plants[0].borderDistanceCm = 30;
  candidate = suggest(options).candidates[0];
  assert.equal(candidate.action, undefined);
  assert.ok(codes(candidate).includes('suggestions.patternChangesLayout'));
  options.catalogue.plants[0].borderDistanceCm = 15;
  options.catalogue.plants[0].id = 'crop-b';
  candidate = suggest(options).candidates[0];
  assert.equal(candidate.action, undefined, 'a replacement cannot silently collapse a mixed pattern to one crop');
});

test('replacement fit uses retained chosen spacing and exposes advisory gaps and unknown references', () => {
  const options = mixedInput();
  options.componentId = 'b';
  options.catalogue.plants[0].plantSpacingCm = 60;
  options.catalogue.plants[0].rowSpacingCm = 60;
  const candidate = suggest(options).candidates[0];
  assert.ok(candidate.action);
  assert.ok(codes(candidate).includes('suggestions.patternPlantSpacing'));
  assert.ok(codes(candidate).includes('suggestions.patternRowSpacing'));
  options.catalogue.plants[0].plantSpacingCm = null;
  options.catalogue.plants[0].rowSpacingCm = null;
  options.catalogue.families[0].plantSpacingCm = null;
  options.catalogue.families[0].rowSpacingCm = null;
  const unknown = suggest(options).candidates[0];
  assert.ok(unknown.action);
  assert.ok(codes(unknown).includes('suggestions.spacingUnknown'));
});

test('equivalent saved crop references are a no-op regardless of JSON property order', () => {
  const options = mixedInput(),
    entry = options.plan.areas[0].pattern.entries[0];
  const reordered = Object.fromEntries(Object.entries(entry.plant).reverse());
  const result = replacePatternCrop(options.plan, options.bed, {
    areaId: 'area',
    componentId: entry.id,
    plant: reordered,
  });
  assert.equal(result.issue, 'suggestions.alreadySelected');
  const refreshed = { ...reordered, typeVersion: reordered.typeVersion + 1 };
  assert.equal(
    replacePatternCrop(options.plan, options.bed, { areaId: 'area', componentId: entry.id, plant: refreshed }).issue,
    undefined,
  );
});

test('all within-row arrangements allow targeted replacement without moving or recolouring retained crops', () => {
  for (const sequence of ['repeat', 'shifted', 'mirrored']) {
    const options = mixedInput('in-row');
    options.plan.areas[0].pattern.sequence = sequence;
    options.componentId = 'b';
    const before = previewAreaPlan(options.plan, options.bed),
      original = structuredClone(options.plan);
    const candidate = suggest(options).candidates.find((candidate) => candidate.id === 'new');
    assert.ok(candidate.action);
    const replaced = replacePatternCrop(options.plan, options.bed, {
      areaId: 'area',
      componentId: 'b',
      plant: candidate.plants[0],
    });
    assert.equal(replaced.issue, undefined);
    assert.equal(replaced.plan.areas[0].pattern.sequence, sequence);
    assert.deepEqual(replaced.plan.areas[0].pattern.entries[0], original.areas[0].pattern.entries[0]);
    assert.deepEqual(
      replaced.preview.points.map(({ plant, ...point }) => point),
      before.points.map(({ plant, ...point }) => point),
    );
    assert.deepEqual(options.plan, original);
  }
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
    regionalGrowingWindow({ references: data, location }, plant(), 'direct_sowing', '2026-12-10').windows[0],
    {
      start: '2026-12-10',
      end: '2027-02-28',
    },
  );
  assert.deepEqual(
    regionalGrowingWindow({ references: data, location }, plant(), 'transplant', '2026-12-10').windows[0],
    {
      start: '2027-03-01',
      end: '2027-04-30',
    },
  );
  assert.equal(
    regionalGrowingWindow({ references: data, location }, plant(), 'seedbed_sowing', '2026-12-10').status,
    'unknown',
  );
  assert.equal(
    regionalGrowingWindow(
      { references: data, location },
      { ...plant(), cultivarId: 'cultivar' },
      'direct_sowing',
      '2026-12-10',
    ).status,
    'unavailable',
  );
  assert.equal(
    regionalGrowingWindow({ references: data, location }, plant(), 'direct_sowing', '2026-03-02').windows[0].start,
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
  const value = { ...plant(), cultivarId: 'cultivar' };
  const data = references({
    plant_types: [{ id: 'crop', moon_preference: 'waxing' }],
    plant_cultivars: [{ id: 'cultivar', plant_type_id: 'crop', moon_preference: null }],
    calendar_windows: [window({ start_month: 6, end_month: 6 })],
  });
  const result = recommendActivityTiming(
    { references: data, location },
    { plants: [value], activity: 'direct_sowing', from: '2026-06-17' },
  );
  assert.equal(result.lunar, 'preferred');
  assert.deepEqual(result.regional, { start: '2026-06-17', end: '2026-06-30' });
  assert.deepEqual(result.recommended, [{ start: '2026-06-17', end: '2026-06-29' }]);
  assert.equal(result.suggestedDay, '2026-06-21');

  data.plant_cultivars[0].moon_preference = 'waning';
  const override = recommendActivityTiming(
    { references: data, location },
    { plants: [value], activity: 'direct_sowing', from: '2026-06-17' },
  );
  assert.equal(override.suggestedDay, '2026-06-30', 'choose the midpoint when the stretch has no weekend');
  data.plant_cultivars[0].moon_preference = 'any';
  assert.equal(
    recommendActivityTiming(
      { references: data, location },
      { plants: [value], activity: 'direct_sowing', from: '2026-06-17' },
    ).lunar,
    undefined,
  );
});

test('mixed activities show evidence gaps and fall back to regional days for phase conflicts', () => {
  const { location } = input();
  const data = references({
    plant_types: [
      { id: 'crop', moon_preference: 'waxing' },
      { id: 'other', moon_preference: 'waning' },
    ],
    plant_calendar_entries: [entry(), entry({ id: 'other', plant_type_id: 'other' })],
    calendar_windows: [
      window({ start_month: 6, end_month: 6 }),
      window({ calendar_entry_id: 'other', start_month: 6, end_month: 7 }),
    ],
  });
  const plants = [plant(), plant('other')];
  const recommend = (crops = plants, from = '2026-06-17') =>
    recommendActivityTiming({ references: data, location }, { plants: crops, activity: 'direct_sowing', from });
  const both = recommend();
  assert.equal(both.lunar, 'conflict');
  assert.deepEqual(both.recommended, [both.regional]);
  assert.equal(both.suggestedDay, '2026-06-21');
  assert.equal(recommend([plant()], '2026-06-30').lunar, 'noMatch');
  assert.equal(recommend([plant()], '2036-06-17').lunar, 'unavailable');
  data.calendar_windows[1].start_month = 7;
  assert.equal(recommend().issue, 'noSharedWindow');
  const unknown = recommend([plant(), plant('missing')]);
  assert.equal(unknown.issue, 'incompleteWindow');
  assert.equal(unknown.crops[0].status, 'known');
  assert.equal(unknown.suggestedDay, undefined);
});

test('transplant readiness matches the exact cultivar and area and inherits or overrides the crop range', () => {
  const variety = { ...plant(), cultivarId: 'runner' };
  const target = { bedId: 'bed', areaId: 'area' };
  const line = (plant, sources, buffer = 0) => ({ plant, sources, buffer, planned: 5 });
  const sowing = (id, date, lines) => ({ id, date, title: id, lines });
  const data = references({
    plant_guidance: [
      {
        plant_type_id: 'crop',
        cultivar_id: null,
        seedbed_transplant_min_days: 42,
        seedbed_transplant_max_days: 56,
      },
    ],
  });
  const linked = [
    sowing('other-cultivar', '2026-03-20', [line({ ...variety, cultivarId: 'other' }, [target])]),
    sowing('crop-only', '2026-03-20', [line(plant(), [target])]),
    sowing('other-bed', '2026-03-20', [line(variety, [{ ...target, bedId: 'east' }])]),
    sowing('unassigned', '2026-03-20', [line(variety, [], 5)]),
    sowing('exact', '2026-04-01', [line(variety, [target])]),
  ];
  const getBatches = (sowings = linked, selections = {}) =>
    transplantBatches([line(variety, [target])], sowings, data, { selections, referencesLoaded: true });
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
  assert.equal(getBatches(linked.slice(0, 4), { [batch.key]: 'unassigned' })[0].selected.id, 'unassigned');

  data.plant_guidance.push({
    plant_type_id: 'crop',
    cultivar_id: 'runner',
    seedbed_transplant_min_days: 20,
    seedbed_transplant_max_days: 28,
  });
  assert.deepEqual(seedbedGrowingDays(data, 'crop', 'runner'), { minDays: 20, maxDays: 28 });
  assert.deepEqual(getBatches()[0].window, { start: '2026-04-21', end: '2026-04-29' });

  const withSecondBatch = [...linked, sowing('second', '', [line(variety, [target])])];
  [batch] = getBatches(withSecondBatch);
  assert.equal(batch.issue, 'chooseBatch');
  assert.equal(getBatches(withSecondBatch, { [batch.key]: 'second' })[0].issue, 'undated');
  data.plant_guidance = [];
  assert.equal(getBatches()[0].issue, 'missingRange');
  assert.deepEqual(transplantReadiness(getBatches()), { pending: true, windows: [] });
});

test('transplant recommendations intersect all seedbed windows with regional dates before using moon phases', () => {
  const { location } = input();
  const data = references({
    plant_types: [{ id: 'crop', moon_preference: 'waxing' }, { id: 'other' }],
    plant_calendar_entries: [
      entry({ activity: 'transplant' }),
      entry({ id: 'other', plant_type_id: 'other', activity: 'transplant' }),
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
        plants: [plant(), plant('other')],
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
  const variety = { ...plant(), cultivarId: 'runner' };
  const data = references({
    plant_types: [{ id: 'crop', moon_preference: 'waxing' }],
    plant_calendar_entries: [entry({ activity: 'seedbed_sowing' })],
    calendar_windows: [window({ start_month: 6, end_month: 6 })],
    plant_guidance: [
      { plant_type_id: 'crop', seedbed_transplant_min_days: 42, seedbed_transplant_max_days: 56 },
      {
        plant_type_id: 'crop',
        cultivar_id: 'runner',
        seedbed_transplant_min_days: 30,
        seedbed_transplant_max_days: 45,
      },
    ],
  });
  const lines = [plant(), variety, variety, plant('unknown')].map((plant) => ({
    plant,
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
      { plants: [variety], activity: 'seedbed_sowing', from, readiness: combineReadiness([constraint]) },
    );
  assert.deepEqual(recommend('2026-06-18').recommended, [{ start: '2026-06-18', end: '2026-06-25' }]);
  assert.equal(recommend('2026-06-18').lunar, 'preferred');
  assert.equal(recommend('2026-06-26').issue, 'noReadinessOverlap');
  assert.equal(recommend('2026-06-18', missing).suggestedDay, undefined);
});
