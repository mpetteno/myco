import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import {
  crop,
  cropSnapshot,
  bounds,
  area,
  plan,
  bed,
  record,
  entry,
  window,
  references,
  input,
  codes,
  rotation,
} from '../../support/fixtures/advice.mjs';
import { patternArea } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { suggest, rotationAdvice, groundHistory, precedingCrops, subtract, replacePatternCrop, previewPlan } =
  await loadModule('tests/unit/advice/suggestion-modules.ts', 'rotation-and-replacement');

after(cleanupModules);

test('history follows physical ground through IDs, moves and replacement beds, with edge contact excluded', () => {
  const records = [
    record('1', '2025-01-01', [bed({ id: 'old', xCm: 100 })]),
    record('2', '2025-06-01', []),
    record('3', '2027-01-01', [bed({ xCm: 100, areaPlan: plan(area({ crop: cropSnapshot('future') })) })]),
  ];
  const observations = groundHistory(records, '2026-11-18');
  assert.equal(observations.length, 1);
  assert.equal(observations[0].xCm, 100);
  assert.equal(observations[0].endedAt, '2025-06-01');
  assert.equal(precedingCrops(observations, { ...bounds, xCm: 100 }).crops[0].observation.crop.id, 'crop');
  assert.equal(precedingCrops(observations, { ...bounds, xCm: 200 }).crops.length, 0);
  assert.equal(precedingCrops(observations, bounds).unknownAreaCm2, 10000);
});

test('unchanged checkpoints extend one observation, including area recreation', () => {
  const observations = groundHistory(
    [
      record('1', '2025-01-01', [bed()]),
      record('2', '2025-02-01', [bed({ id: 'replacement', areaPlan: plan(area({ id: 'new-area' })) })]),
    ],
    '2026-11-18',
  );
  assert.equal(observations.length, 1);
  assert.equal(observations[0].since, '2025-01-01');
  assert.equal(observations[0].lastDate, '2025-02-01');
  assert.equal(observations[0].recordId, '2');
});

test('splits and partial overlap retain the latest predecessor on each ground portion', () => {
  const observations = groundHistory(
    [
      record('1', '2025-01-01', [bed()]),
      record('2', '2025-02-01', [bed({ areaPlan: plan(area({ widthCm: 50, crop: cropSnapshot('new') })) })]),
    ],
    '2026-11-18',
  );
  const result = precedingCrops(observations, bounds);
  assert.equal(result.unknownAreaCm2, 0);
  assert.deepEqual(
    result.crops.map((c) => [c.observation.crop.id, c.overlapCm2]),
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

test('same-day record ordering and planned exclusion retain saved crop identity', () => {
  const observations = groundHistory(
    [
      record('2', '2025-01-01', [bed({ areaPlan: plan(area({ crop: cropSnapshot('new') })) })]),
      record('1', '2025-01-01', [bed()]),
      record('3', '2025-02-01', [], { status: 'planned' }),
    ],
    '2026-11-18',
  );
  assert.equal(precedingCrops(observations, bounds).crops[0].observation.crop.id, 'new');
  assert.equal(observations.find((o) => o.crop.id === 'crop').endedAt, '2025-01-01');
  // A planned record with an empty garden would end the crop if it counted.
  assert.equal(observations.find((o) => o.crop.id === 'new').endedAt, undefined);
});

test('rotation rules are directional, prefer cultivar specificity, and resolve ties to caution', () => {
  const current = { ...cropSnapshot(), cultivarId: 'cultivar' },
    previous = cropSnapshot('old', 'old-family');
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

test('a rule naming the cultivar on one side beats a rule naming the crop on both', () => {
  const current = { ...cropSnapshot(), cultivarId: 'cultivar' },
    previous = cropSnapshot('old', 'old-family');
  const variety = rotation({
    id: 'variety',
    current_family_id: null,
    current_cultivar_id: 'cultivar',
    relationship: 'favourable_after',
  });
  const crops = rotation({
    id: 'crops',
    current_family_id: null,
    current_crop_id: 'crop',
    previous_family_id: null,
    previous_crop_id: 'old',
  });
  const advice = rotationAdvice(current, previous, [crops, variety]);
  assert.equal(advice.relationship, 'favourable_after');
  assert.deepEqual(
    advice.rules.map((rule) => rule.id),
    ['variety'],
  );
});

test('rotation intervals use removal upper bounds and never invent removal of ongoing crops', () => {
  const data = references({
    plant_guidance: [{ id: 'care', version: 1, crop_id: 'crop', cultivar_id: null, rotation_years: 2 }],
  });
  const history = groundHistory([record('1', '2020-01-01', [bed()]), record('2', '2025-01-01', [])], '2026-11-18');
  assert.ok(
    codes(suggest(input({ references: data, history })).candidates[0]).includes('suggestions.rotationInterval'),
  );
  assert.ok(
    !codes(suggest(input({ references: data, history, date: '2027-01-01' })).candidates[0]).includes(
      'suggestions.rotationInterval',
    ),
  );
  const ongoing = groundHistory([record('1', '2020-01-01', [bed()])], '2030-01-01');
  const result = suggest(input({ references: data, history: ongoing, date: '2030-01-01' }));
  assert.equal(
    result.candidates[0].reasons.find((r) => r.code === 'suggestions.rotationInterval').values.date,
    '2020-01-01',
  );
  assert.ok(result.notices.ground.rotation.some((r) => r.code === 'suggestions.ongoing'));
});

test('mixtures evaluate every component and preserve all predecessors observed together', () => {
  const catalogue = input().catalogue;
  catalogue.crops.push(crop('other'));
  const mixtures = [
    {
      id: 'mix',
      name: 'Mix',
      version: 1,
      notes: '',
      components: [
        { cropId: 'crop', cultivarId: null, percentage: 50 },
        { cropId: 'other', cultivarId: null, percentage: 50 },
      ],
    },
  ];
  const data = references({
    plant_calendar_entries: [entry(), entry({ id: 'other-entry', crop_id: 'other' })],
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
          { crop: cropSnapshot(), percentage: 50 },
          { crop: cropSnapshot('other'), percentage: 50 },
        ],
      },
    },
  });
  const observations = groundHistory([record('1', '2025-01-01', [bed({ areaPlan: plan(mixtureArea) })])], '2026-11-18');
  assert.equal(precedingCrops(observations, bounds).crops.length, 2);
});

test('companion advice uses the last recorded broadcast neighbors and excludes the crop on the target ground', () => {
  const catalogue = input().catalogue;
  catalogue.crops.push(crop('other'));
  catalogue.rules = [
    {
      id: 'caution',
      version: 1,
      first: { kind: 'crop', id: 'crop' },
      second: { kind: 'crop', id: 'other' },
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
    sowing: { kind: 'crop', crop: cropSnapshot('other') },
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
          { crop: cropSnapshot('other'), percentage: 50 },
          { crop: cropSnapshot('third'), percentage: 50 },
        ],
      },
    },
  };
  const draftWithNeighbor = plan(area(), neighbor);
  const draftWithoutNeighbor = plan(area());
  const recordedTarget = area({ crop: cropSnapshot('other') });
  const wideRecord = (id, date, layout) => record(id, date, [{ ...wideBed, areaPlan: layout }]);

  for (const recordedNeighbor of [neighbor, mixture]) {
    const recorded = wideRecord('1', '2026-01-01', plan(recordedTarget, recordedNeighbor));
    const history = groundHistory([recorded], '2026-11-18');
    const before = suggest(input({ catalogue, bed: wideBed, plan: draftWithNeighbor, history }));
    const after = suggest(input({ catalogue, bed: wideBed, plan: draftWithoutNeighbor, history }));
    assert.deepEqual(after.candidates, before.candidates);
    assert.deepEqual(
      after.candidates[0].reasons
        .filter((reason) => reason.code === 'suggestions.companionCaution')
        .map((reason) => reason.values.crop),
      ['other'],
    );

    const newer = wideRecord('2', '2026-10-01', plan(recordedTarget));
    const updatedHistory = groundHistory([recorded, newer], '2026-11-18');
    const updated = suggest(input({ catalogue, bed: wideBed, plan: draftWithNeighbor, history: updatedHistory }));
    assert.ok(!codes(updated.candidates[0]).includes('suggestions.companionCaution'));
  }
});

test('draft living mulch does not add companion warnings, but proposed mixture components are checked together', () => {
  const catalogue = input().catalogue;
  catalogue.crops.push(crop('other'));
  catalogue.rules = [
    {
      id: 'caution',
      version: 1,
      first: { kind: 'crop', id: 'crop' },
      second: { kind: 'crop', id: 'other' },
      relationship: 'caution',
      notes: 'Rule',
    },
  ];
  const selected = area({ mulch: [{ id: 'layer', material: { cropId: 'other' } }] });
  const mixtures = [
    {
      id: 'mix',
      name: 'Mix',
      version: 1,
      notes: '',
      components: [
        { cropId: 'crop', cultivarId: null, percentage: 50 },
        { cropId: 'other', cultivarId: null, percentage: 50 },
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
  const current = { ...cropSnapshot(), cultivarId: 'current-variety' },
    previous = { ...cropSnapshot('other'), cultivarId: 'previous-variety' };
  const rules = [],
    before = structuredClone([current, previous, rules]);
  assert.deepEqual(rotationAdvice(current, previous, rules), {
    rules: [],
    relationship: 'avoid_after',
    automatic: true,
  });
  assert.equal(rotationAdvice(current, cropSnapshot('other', 'different-family'), rules).relationship, 'unknown');
  assert.equal(
    rotationAdvice({ ...current, familyId: '' }, { ...previous, familyId: '' }, rules).relationship,
    'unknown',
  );
  assert.deepEqual([current, previous, rules], before);
});

test('explicit family, crop and cultivar exceptions override the automatic fallback while caution still wins specificity ties', () => {
  const current = { ...cropSnapshot(), cultivarId: 'current-variety' },
    previous = { ...cropSnapshot('old'), cultivarId: 'old-variety' };
  const broad = rotation({ previous_family_id: 'family', relationship: 'favourable_after' });
  assert.equal(rotationAdvice(current, previous, [broad]).relationship, 'favourable_after');
  assert.equal(rotationAdvice(current, previous, [broad]).automatic, false);
  const cropRule = rotation({
    id: 'crop-exception',
    current_family_id: null,
    current_crop_id: 'crop',
    previous_family_id: null,
    previous_crop_id: 'old',
    relationship: 'favourable_after',
  });
  const cultivarRule = {
    ...cropRule,
    id: 'cultivar-exception',
    current_crop_id: null,
    current_cultivar_id: 'current-variety',
    previous_crop_id: null,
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
    [record('1', '2025-01-01', [bed({ areaPlan: plan(area({ crop: cropSnapshot('old') })) })])],
    '2026-11-18',
  );
  const before = structuredClone(history);
  for (const data of [references(), null]) {
    const candidate = suggest(input({ history, references: data })).candidates[0];
    const reasons = candidate.reasons.filter((r) => r.code === 'suggestions.rotationFamily');
    assert.equal(reasons.length, 1);
    assert.equal(reasons[0].caution, true);
    assert.deepEqual(reasons[0].sourceIds, ['1']);
    assert.equal(reasons[0].values.crop, 'old');
    assert.equal(reasons[0].values.family, 'family');
  }
  assert.deepEqual(history, before);
  const distant = history.map((o) => ({ ...o, xCm: 100 }));
  assert.ok(!codes(suggest(input({ history: distant })).candidates[0]).includes('suggestions.rotationFamily'));
  assert.ok(!codes(suggest(input({ history: null })).candidates[0]).includes('suggestions.rotationFamily'));
});

test('interval warnings replace duplicate automatic warnings, while explicit exceptions retain independent interval warnings', () => {
  const history = groundHistory(
    [record('1', '2025-01-01', [bed({ areaPlan: plan(area({ crop: cropSnapshot('old') })) })])],
    '2026-11-18',
  );
  const data = references({
    plant_guidance: [{ id: 'care', version: 1, crop_id: 'crop', cultivar_id: null, rotation_years: 3 }],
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
      current_crop_id: 'crop',
      previous_family_id: null,
      previous_crop_id: 'old',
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
  catalogue.crops.push(crop('unrelated', 'other-family'));
  catalogue.families.push(
    { id: 'other-family', name: 'Other family', version: 1 },
    { id: 'new-family', name: 'New family', version: 1 },
  );
  const history = groundHistory(
    [record('1', '2025-01-01', [bed({ areaPlan: plan(area({ crop: cropSnapshot('old') })) })])],
    '2026-11-18',
  );
  const mixtures = [
    {
      id: 'mix',
      name: 'Mix',
      version: 1,
      notes: '',
      components: [
        { cropId: 'crop', cultivarId: null, percentage: 50 },
        { cropId: 'unrelated', cultivarId: null, percentage: 50 },
      ],
    },
  ];
  const data = references({
    plant_calendar_entries: [entry(), entry({ id: 'unrelated-entry', crop_id: 'unrelated' })],
    calendar_windows: [window(), window({ id: 'unrelated-window', calendar_entry_id: 'unrelated-entry' })],
  });
  const result = suggest(input({ history, catalogue, mixtures, references: data }));
  assert.equal(result.candidates[0].id, 'unrelated');
  assert.equal(
    result.candidates.find((c) => c.id === 'mixture:mix').reasons.filter((r) => r.code === 'suggestions.rotationFamily')
      .length,
    1,
  );
  const savedFamily = history[0].crop.familyId;
  catalogue.crops[0].familyId = 'new-family';
  assert.ok(
    !codes(suggest(input({ history, catalogue })).candidates.find((c) => c.id === 'crop')).includes(
      'suggestions.rotationFamily',
    ),
  );
  assert.equal(history[0].crop.familyId, savedFamily);
});

// Every crop region of a preview, area by area.
const regionsOf = (preview) => [...preview.areas.values()].flatMap((area) => area.regions);

// The plan with its first area changed: a new plan, as the app makes one.
const withFirstArea = (value, changes) => ({
  ...value,
  areas: [{ ...value.areas[0], ...changes }, ...value.areas.slice(1)],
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
      families: [{ ...crop('family-a'), id: 'family-a' }],
      crops: [crop('new', 'family-a')],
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
      component = selected.pattern.components[1];
    options.componentId = component.id;
    const original = structuredClone(options.plan),
      suggestion = suggest(options).candidates.find((candidate) => candidate.id === 'new');
    assert.equal(suggestion.action.componentId, component.id);
    assert.equal(suggestion.action.planKey, JSON.stringify(original));
    const result = replacePatternCrop(options.plan, options.bed, {
      areaId: 'area',
      componentId: component.id,
      crop: suggestion.crops[0],
    });
    assert.equal(result.issue, undefined);
    const expected = structuredClone(original);
    expected.areas[0].pattern.components[1].crop = suggestion.crops[0];
    assert.deepEqual(result.plan, expected);
    assert.deepEqual(options.plan, original);
    const coordinates = (preview) =>
      preview.points.map(({ xCm, yCm, rowIndex, componentId }) => ({ xCm, yCm, rowIndex, componentId }));
    assert.deepEqual(coordinates(result.preview), coordinates(previewPlan(original, options.bed)));
    assert.equal(result.plan.areas[0].pattern.components[1].plantSpacingCm, component.plantSpacingCm);
  }
});

test('mixed replacements use recorded companions outside the selected entry as draft crops change', () => {
  const options = mixedInput();
  options.componentId = 'b';
  const recordedPlan = structuredClone(options.plan);
  const recordedNeighbor = recordedPlan.areas[0].pattern.components[0].crop;
  options.catalogue.rules = [
    {
      id: 'recorded-neighbor',
      version: 1,
      first: { kind: 'crop', id: 'new' },
      second: { kind: 'crop', id: recordedNeighbor.id },
      relationship: 'caution',
      notes: 'Recorded neighbor',
    },
  ];
  options.mixtures = [
    { id: 'mix', name: 'Mix', version: 1, components: [{ cropId: 'new', cultivarId: null, percentage: 100 }] },
  ];
  const history = groundHistory(
    [record('1', '2026-01-01', [{ ...options.bed, areaPlan: recordedPlan }])],
    options.date,
  );
  assert.ok(!codes(suggest(options).candidates[0]).includes('suggestions.companionCaution'));

  const before = suggest({ ...options, history });
  const editedPlan = structuredClone(options.plan);
  editedPlan.areas[0].pattern.components[0].crop = cropSnapshot('draft-only', recordedNeighbor.familyId);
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
    const regions = regionsOf(previewPlan(options.plan, options.bed));
    options.history = regions.map((region) => ({
      ...region,
      crop: cropSnapshot(region.componentId === 'a' ? 'outside' : 'inside', 'family-a'),
      since: '2025-01-01',
      lastDate: '2025-01-01',
      endedAt: '2025-02-01',
      recordId: region.componentId,
      order: 1,
    }));
    const result = suggest(options),
      rotation = result.candidates[0].reasons.filter((reason) => reason.code === 'suggestions.rotationFamily');
    assert.deepEqual(
      rotation.map((reason) => reason.sourceIds),
      [['b']],
    );
    const evidence = result.notices.ground.observations.filter(
      (reason) => reason.code === 'suggestions.componentHistoryEvidence',
    );
    assert.equal(evidence.length, 1);
    assert.equal(evidence[0].values.percent, 100);
    assert.equal(evidence[0].values.crop, 'inside');
  }
});

test('repeated alternating components use disjoint strips and affect only the selected occurrence', () => {
  const options = mixedInput('alternating'),
    area = options.plan.areas[0];
  area.rowCount = 3;
  area.pattern.components = [
    area.pattern.components[0],
    { ...structuredClone(area.pattern.components[0]), id: 'second-a' },
    area.pattern.components[1],
  ];
  options.componentId = 'second-a';
  const regions = regionsOf(previewPlan(options.plan, options.bed));
  options.history = regions.map((region) => ({
    ...region,
    crop: cropSnapshot(region.componentId, 'family-a'),
    since: '2025-01-01',
    lastDate: '2025-01-01',
    endedAt: '2025-02-01',
    recordId: region.componentId,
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
    crop: suggestion.crops[0],
  });
  assert.equal(result.plan.areas[0].pattern.components[0].crop.id, 'crop-a');
  assert.equal(result.plan.areas[0].pattern.components[1].crop.id, 'new');
  // Five rows of a and b: a's three strips are 0-25, 42.5-60 and 77.5-100 cm across.
  options.plan = withFirstArea(options.plan, {
    rowCount: 5,
    pattern: { ...area.pattern, components: [area.pattern.components[0], area.pattern.components[2]] },
  });
  options.componentId = 'a';
  const grown = (widthCm) => ({
    ...bounds,
    widthCm,
    lengthCm: 200,
    crop: cropSnapshot('old', 'family-a'),
    since: '2025-01-01',
    lastDate: '2025-01-01',
    endedAt: '2025-02-01',
    recordId: 'ground',
    order: 1,
  });
  const evidence = (history) =>
    suggest({ ...options, history })
      .notices.ground.observations.filter((reason) => reason.code === 'suggestions.componentHistoryEvidence')
      .map((reason) => reason.values.percent);
  assert.deepEqual(evidence([grown(100)]), [100]);
  // Half the bed holds 25 + 7.5 of a's 65 cm: one notice for all three strips.
  assert.deepEqual(evidence([grown(50)]), [50]);
});

test('incomplete patterns, missing targets, invalid references and geometry-changing crops have no Apply action', () => {
  const options = mixedInput(),
    original = structuredClone(options.plan);
  assert.equal(
    replacePatternCrop(options.plan, options.bed, { areaId: 'area', componentId: 'missing', crop: cropSnapshot('new') })
      .issue,
    'suggestions.componentMissing',
  );
  options.componentId = 'missing';
  assert.equal(suggest(options).candidates.length, 0);
  options.componentId = 'a';
  options.plan = withFirstArea(original, { rowSpacingCm: 0 });
  assert.equal(suggest(options).candidates[0].action, undefined);
  assert.ok(suggest(options).notices.other.some((reason) => reason.code === 'suggestions.patternIncomplete'));
  options.plan = withFirstArea(original, { clearancesCm: { left: 20 } });
  options.catalogue.crops[0].borderDistanceCm = 25;
  let candidate = suggest(options).candidates[0];
  assert.equal(candidate.action, undefined);
  assert.ok(codes(candidate).includes('suggestions.patternInvalid'));
  options.plan = original;
  options.catalogue.crops[0].borderDistanceCm = 30;
  candidate = suggest(options).candidates[0];
  assert.equal(candidate.action, undefined);
  assert.ok(codes(candidate).includes('suggestions.patternChangesLayout'));
  options.catalogue.crops[0].borderDistanceCm = 15;
  options.catalogue.crops[0].id = 'crop-b';
  candidate = suggest(options).candidates[0];
  assert.equal(candidate.action, undefined, 'a replacement cannot silently collapse a mixed pattern to one crop');
});

test('replacement fit uses retained chosen spacing and exposes advisory gaps and unknown references', () => {
  const options = mixedInput();
  options.componentId = 'b';
  options.catalogue.crops[0].plantSpacingCm = 60;
  options.catalogue.crops[0].rowSpacingCm = 60;
  const candidate = suggest(options).candidates[0];
  assert.ok(candidate.action);
  assert.ok(codes(candidate).includes('suggestions.patternPlantSpacing'));
  assert.ok(codes(candidate).includes('suggestions.patternRowSpacing'));
  options.catalogue.crops[0].plantSpacingCm = null;
  options.catalogue.crops[0].rowSpacingCm = null;
  options.catalogue.families[0].plantSpacingCm = null;
  options.catalogue.families[0].rowSpacingCm = null;
  const unknown = suggest(options).candidates[0];
  assert.ok(unknown.action);
  assert.ok(codes(unknown).includes('suggestions.spacingUnknown'));
});

test('equivalent saved crop references are a no-op regardless of JSON property order', () => {
  const options = mixedInput(),
    entry = options.plan.areas[0].pattern.components[0];
  const reordered = Object.fromEntries(Object.entries(entry.crop).reverse());
  const result = replacePatternCrop(options.plan, options.bed, {
    areaId: 'area',
    componentId: entry.id,
    crop: reordered,
  });
  assert.equal(result.issue, 'suggestions.alreadySelected');
  const refreshed = { ...reordered, typeVersion: reordered.typeVersion + 1 };
  assert.equal(
    replacePatternCrop(options.plan, options.bed, { areaId: 'area', componentId: entry.id, crop: refreshed }).issue,
    undefined,
  );
});

test('all within-row arrangements allow targeted replacement without moving or recolouring retained crops', () => {
  for (const sequence of ['repeat', 'shifted', 'mirrored']) {
    const options = mixedInput('in-row');
    options.plan.areas[0].pattern.sequence = sequence;
    options.componentId = 'b';
    const before = previewPlan(options.plan, options.bed),
      original = structuredClone(options.plan);
    const candidate = suggest(options).candidates.find((candidate) => candidate.id === 'new');
    assert.ok(candidate.action);
    const replaced = replacePatternCrop(options.plan, options.bed, {
      areaId: 'area',
      componentId: 'b',
      crop: candidate.crops[0],
    });
    assert.equal(replaced.issue, undefined);
    assert.equal(replaced.plan.areas[0].pattern.sequence, sequence);
    assert.deepEqual(replaced.plan.areas[0].pattern.components[0], original.areas[0].pattern.components[0]);
    assert.deepEqual(
      replaced.preview.points.map(({ crop: cropSnapshot, ...point }) => point),
      before.points.map(({ crop: cropSnapshot, ...point }) => point),
    );
    assert.deepEqual(options.plan, original);
  }
});

test('a crop suggested for the harvested rows of a mixed area can be applied, and is planted there', () => {
  const options = mixedInput();
  options.componentId = 'a';
  const all = previewPlan(options.plan, options.bed).points.map((point) => point.positionId);
  const standing = all.filter((position) => position.split(':')[1] === '1');
  options.plan = withFirstArea(options.plan, { occupiedPlantPositions: standing });
  const suggestion = suggest(options).candidates.find((candidate) => candidate.id === 'new');
  assert.ok(suggestion.action, 'the harvested rows can be planted again');
  const result = replacePatternCrop(options.plan, options.bed, {
    areaId: 'area',
    componentId: 'a',
    crop: suggestion.crops[0],
  });
  assert.equal(result.issue, undefined);
  assert.deepEqual(
    result.preview.points.map((point) => point.positionId),
    all,
  );
});
