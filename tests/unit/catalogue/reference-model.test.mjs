import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/reference.ts', 'reference-model');
after(cleanupModules);

const crop = {
  id: 'watermelon',
  name: 'Watermelon',
  notes: '',
  familyId: 'cucurbits',
  plantSpacingCm: 100,
  rowSpacingCm: 200,
  borderDistanceCm: 15,
  livingMulchEnabled: true,
  version: 3,
};

const cultivar = {
  id: 'crimson',
  name: 'Crimson Sweet',
  notes: '',
  cropId: crop.id,
  plantSpacingCm: 120,
  rowSpacingCm: null,
  borderDistanceCm: null,
  livingMulchEnabled: null,
  version: 2,
};

const catalogue = {
  families: [{ id: crop.familyId, name: 'Cucurbitaceae', version: 1 }],
  crops: [crop],
  cultivars: [cultivar],
  rules: [],
};

test('cultivars inherit independently and snapshots retain crop identity, cultivar identity and effective spacing', () => {
  const snapshot = model.snapshotCrop(crop, catalogue, cultivar);
  assert.equal(snapshot.id, crop.id);
  assert.equal(snapshot.name, crop.name);
  assert.equal(snapshot.cultivarId, cultivar.id);
  assert.equal(snapshot.cultivarVersion, 2);
  assert.equal(snapshot.plantSpacingCm, 120);
  assert.equal(snapshot.rowSpacingCm, 200);
  crop.plantSpacingCm = 50;
  cultivar.name = 'Changed';
  assert.equal(snapshot.plantSpacingCm, 120);
  assert.equal(snapshot.cultivarName, 'Crimson Sweet');
});

test('a crop is grown with its cultivar’s values, else its own, else its family’s spacing', () => {
  const family = {
    id: 'cucurbits',
    name: 'Cucurbitaceae',
    notes: '',
    plantSpacingCm: 90,
    rowSpacingCm: 210,
    version: 1,
  };
  const own = {
    ...crop,
    plantSpacingCm: 100,
    rowSpacingCm: null,
    livingMulchEnabled: true,
    moonPreference: 'waxing',
  };
  const variety = { ...cultivar, plantSpacingCm: 120, borderDistanceCm: 30, livingMulchEnabled: false };
  assert.deepEqual(model.effectiveCrop(own, undefined, family), {
    plantSpacingCm: 100,
    rowSpacingCm: 210,
    borderDistanceCm: 15,
    livingMulchEnabled: true,
    moonPreference: 'waxing',
  });
  assert.deepEqual(model.effectiveCrop(own, variety, family), {
    plantSpacingCm: 120,
    rowSpacingCm: 210,
    borderDistanceCm: 30,
    livingMulchEnabled: false,
    moonPreference: 'waxing',
  });
  // A cultivar's own moon, "any" included, replaces its crop's; an empty one inherits it.
  assert.equal(model.effectiveCrop(own, { ...variety, moonPreference: 'any' }).moonPreference, 'any');
  assert.equal(model.effectiveCrop(own, { ...variety, moonPreference: null }).moonPreference, 'waxing');
  // Nothing set anywhere: no spacing, no living mulch, any moon.
  const bare = { ...own, plantSpacingCm: null, livingMulchEnabled: undefined, moonPreference: undefined };
  assert.deepEqual(model.effectiveCrop(bare), {
    plantSpacingCm: null,
    rowSpacingCm: null,
    borderDistanceCm: 15,
    livingMulchEnabled: false,
    moonPreference: 'any',
  });
  assert.throws(() => model.effectiveCrop(own, { ...variety, cropId: 'wrong' }), /does not belong/);
});

test('a cultivar’s care inherits each empty value from its crop’s and holds only care values', () => {
  const row = (values) => ({
    id: values.cultivar_id ?? 'crop-care',
    version: 1,
    crop_id: 'crop',
    cultivar_id: null,
    sun_requirement: null,
    tolerates_shade: null,
    rotation_years: null,
    organic_feed_level: null,
    base_compost_kg: null,
    base_manure_kg: null,
    base_pellets_g: null,
    succession_days: null,
    succession_turns: null,
    feed_in_planting_hole: null,
    reduce_water_before_harvest: null,
    stop_water_before_harvest: null,
    watering_notes: null,
    seedbed_transplant_min_days: null,
    seedbed_transplant_max_days: null,
    seedbed_survival_percent: null,
    preparation_category_id: null,
    ...values,
  });
  const data = {
    plant_guidance: [
      row({ rotation_years: 3, organic_feed_level: 'medium', feed_in_planting_hole: true }),
      row({ cultivar_id: 'variety', organic_feed_level: 'abundant', feed_in_planting_hole: false }),
    ],
  };
  const care = model.effectiveGuidance(data, 'crop', 'variety');
  assert.equal(care.rotation_years, 3);
  assert.equal(care.organic_feed_level, 'abundant');
  assert.equal(care.feed_in_planting_hole, false);
  for (const column of ['id', 'version', 'crop_id', 'cultivar_id']) assert.equal(column in care, false, column);
  // With no row, every value is empty.
  const none = model.effectiveGuidance({ plant_guidance: [] }, 'crop');
  assert.equal(none.organic_feed_level, null);
  assert.ok(Object.values(none).every((value) => value === null));
  assert.deepEqual(Object.keys(none), Object.keys(care));
});

test('crops planted together take the most turns and the longest days of theirs, a cultivar’s before its crop’s', () => {
  const care = (crop_id, cultivar_id, succession_turns, succession_days) => ({
    crop_id,
    cultivar_id,
    succession_turns,
    succession_days,
  });
  const data = {
    plant_guidance: [care('crop', null, 6, 14), care('crop', 'variety', 2, null), care('other', null, 4, 21)],
  };
  const own = { id: 'crop', cultivarId: 'variety' };
  assert.equal(model.successionTurns(data, [{ id: 'crop' }]), 6);
  assert.equal(model.successionTurns(data, [own]), 2);
  assert.equal(model.successionDays(data, [own]), 14);
  assert.equal(model.successionTurns(data, [own, { id: 'other' }]), 4);
  assert.equal(model.successionDays(data, [own, { id: 'other' }]), 21);
  assert.equal(model.successionTurns(data, [{ id: 'unknown' }]), null);
});

test('care overrides preserve explicit false and missing activity overrides inherit while empty overrides suppress', () => {
  const data = {
    plant_guidance: [
      { crop_id: 'crop', cultivar_id: null, feed_in_planting_hole: true, watering_notes: 'Often' },
      { crop_id: 'crop', cultivar_id: 'variety', feed_in_planting_hole: false, watering_notes: null },
    ],
    plant_calendar_entries: [
      {
        id: 'base',
        crop_id: 'crop',
        calendar_profile_id: 'italy',
        cultivar_id: null,
        activity: 'harvest',
        planting_method: 'plant',
      },
      {
        id: 'override-without-windows',
        crop_id: 'crop',
        calendar_profile_id: 'italy',
        cultivar_id: 'variety',
        activity: 'harvest',
        planting_method: 'plant',
      },
      {
        id: 'sow',
        crop_id: 'crop',
        calendar_profile_id: 'italy',
        cultivar_id: null,
        activity: 'direct_sowing',
        planting_method: 'seed',
      },
    ],
  };
  const care = model.effectiveGuidance(data, 'crop', 'variety');
  assert.equal(care.feed_in_planting_hole, false);
  assert.equal(care.watering_notes, 'Often');
  assert.deepEqual(
    model.effectiveCalendar(data, 'crop', 'italy', 'variety').map((row) => row.id),
    ['sow', 'override-without-windows'],
  );
  assert.deepEqual(
    model.effectiveCalendar(data, 'crop', 'italy').map((row) => row.id),
    ['base', 'sow'],
  );
});

test('a region location allows an optional trimmed city and nothing else', () => {
  const location = {
    displayName: 'Milano, Italy',
    city: 'Milano',
    countryCode: 'IT',
    regionCode: 'IT-25',
  };
  assert.equal(model.validGardenLocation(location), true);
  const region = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
  assert.deepEqual(model.createRegionLocation('IT-25'), region);
  assert.deepEqual(model.createRegionLocation('IT-25', ' Milano '), {
    ...region,
    displayName: 'Milano, Lombardia',
    city: 'Milano',
  });
  assert.deepEqual(model.createRegionLocation('IT-25', '  '), region);
  assert.equal(model.validGardenLocation(region), true);
  assert.equal(model.createRegionLocation('IT-82'), undefined);
  assert.equal(model.createRegionLocation(''), undefined);
  assert.equal(model.createRegionLocation('IT-25', 'a'.repeat(101)), undefined);
  for (const value of [
    undefined,
    {},
    { ...region, city: 12 },
    { ...region, city: 'a'.repeat(101) },
    { ...region, latitude: 45 },
    { ...region, displayName: ' ' },
    { ...location, regionCode: 'IT-82' },
    { ...region, latitude: 45.46, longitude: 9.19 },
    { ...location, countryCode: 'FR' },
    { ...location, enteredLocation: 'Milano' },
  ])
    assert.equal(model.validGardenLocation(value), false);
});

test('linked lists deduplicate inherited targets using the most specific relationship', () => {
  const data = {
    plant_guidance: [],
    plant_depths: [],
    calendar_profiles: [],
    care_rules: [],
    rotation_rules: [
      {
        id: 'broad',
        version: 1,
        current_family_id: 'family',
        previous_crop_id: 'other',
        relationship: 'avoid_after',
        notes: '',
      },
      {
        id: 'specific',
        version: 1,
        current_crop_id: 'crop',
        previous_crop_id: 'other',
        relationship: 'favourable_after',
        notes: '',
      },
    ],
  };
  const catalogue = {
    families: [],
    crops: [{ id: 'crop', familyId: 'family', name: 'Crop', notes: '', version: 1 }],
    cultivars: [{ id: 'variety', cropId: 'crop', name: 'Variety', notes: '', version: 1 }],
    rules: [
      {
        id: 'broad',
        version: 1,
        first: { kind: 'family', id: 'family' },
        second: { kind: 'crop', id: 'other' },
        relationship: 'caution',
        notes: '',
      },
      {
        id: 'specific',
        version: 1,
        first: { kind: 'crop', id: 'crop' },
        second: { kind: 'crop', id: 'other' },
        relationship: 'companion',
        notes: '',
      },
    ],
  };
  const draft = model.createCropDraft(data, catalogue, 'crop', 'variety');
  assert.equal(draft.rows.filter((row) => row.table === 'companion_rules').length, 1);
  assert.equal(draft.rows.find((row) => row.table === 'companion_rules').values.relationship, 'companion');
  assert.equal(draft.rows.filter((row) => row.table === 'rotation_rules').length, 1);
  assert.equal(draft.rows.find((row) => row.table === 'rotation_rules').values.relationship, 'favourable_after');
  const moved = model.linkCropRelationship(draft, draft, 'companion_rules', {
    target: 'crop:other',
    relationship: 'caution',
  });
  const changes = model.cropChanges(moved, draft, 'crop', 'variety').map(({ change }) => change);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].id, null);
  assert.equal(changes[0].source_id, 'specific');
  assert.equal(changes[0].details.cultivar_b_id, 'variety');
  assert.deepEqual(
    model.linkCropRelationship(moved, draft, 'companion_rules', { target: 'crop:other', relationship: 'companion' }),
    draft,
  );
  assert.deepEqual(
    model.removeCropRelationship(moved, draft, moved.rows.find((row) => row.table === 'companion_rules').key),
    draft,
  );
});

test('calendar normalization preserves every month for every pair of month ranges', () => {
  for (let a = 1; a <= 12; a++)
    for (let b = 1; b <= 12; b++)
      for (let c = 1; c <= 12; c++)
        for (let d = 1; d <= 12; d++) {
          const input = [
            { start_month: a, end_month: b },
            { start_month: c, end_month: d },
          ];
          const output = model.normalizeWindows(input);
          assert.deepEqual(model.normalizeWindows(output), output);
          for (let month = 1; month <= 12; month++)
            assert.equal(
              output.some((w) => model.monthInWindow(month, w.start_month, w.end_month)),
              input.some((w) => model.monthInWindow(month, w.start_month, w.end_month)),
            );
        }
  assert.deepEqual(model.normalizeWindows([]), []);
  assert.throws(() => model.normalizeWindows([{ start_month: 0, end_month: 3 }]));
});
