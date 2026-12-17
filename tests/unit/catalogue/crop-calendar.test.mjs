import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/reference.ts', 'crop-calendar');
after(cleanupModules);

// A calendar entry of the crop `crop` in the profile `italy`, and a month window of one.
const entry = (id, values = {}) => ({
  id,
  version: 1,
  calendar_profile_id: 'italy',
  crop_id: 'crop',
  cultivar_id: null,
  activity: 'direct_sowing',
  planting_method: 'seed',
  notes: '',
  ...values,
});

const window = (id, entryId, start, end) => ({
  id,
  version: 1,
  calendar_entry_id: entryId,
  start_month: start,
  end_month: end,
});

const source = (entries, windows) => ({
  references: { plant_calendar_entries: entries, calendar_windows: windows },
  profileId: 'italy',
});

const crop = { id: 'crop' };

test(
  'a crop’s calendar is known with months, unavailable with entries and no month, unknown with nothing',
  { todo: 'red: one calendar lookup (Stage 6)' },
  () => {
    const known = model.cropCalendar(source([entry('sow')], [window('spring', 'sow', 3, 5)]), crop, ['direct_sowing']);
    assert.equal(known.status, 'known');
    assert.deepEqual(
      known.entries.map((item) => item.id),
      ['sow'],
    );
    assert.equal(known.contains(4), true);
    assert.equal(known.contains(6), false);
    const unavailable = model.cropCalendar(source([entry('sow')], []), crop, ['direct_sowing']);
    assert.equal(unavailable.status, 'unavailable');
    assert.equal(unavailable.contains(4), false);
    const unknown = model.cropCalendar(source([], []), crop, ['direct_sowing']);
    assert.equal(unknown.status, 'unknown');
    assert.deepEqual(unknown.entries, []);
    // Only the work asked about counts; without a regional calendar or a catalogue nothing is known.
    const sowing = source([entry('sow')], [window('spring', 'sow', 3, 5)]);
    assert.equal(model.cropCalendar(sowing, crop, ['harvest']).status, 'unknown');
    assert.equal(model.cropCalendar({ ...sowing, profileId: undefined }, crop, ['direct_sowing']).status, 'unknown');
    assert.equal(model.cropCalendar({ ...sowing, references: null }, crop, ['direct_sowing']).status, 'unknown');
  },
);

test(
  'a crop’s calendar runs over the new year, and one entry’s months are its own',
  { todo: 'red: one calendar lookup (Stage 6)' },
  () => {
    const calendar = model.cropCalendar(
      source(
        [entry('sow'), entry('harvest', { activity: 'harvest', planting_method: 'plant' })],
        [window('winter', 'sow', 11, 2), window('summer', 'harvest', 7, 8)],
      ),
      crop,
      ['direct_sowing', 'harvest'],
    );
    for (const month of [11, 12, 1, 2, 7, 8]) assert.equal(calendar.contains(month), true, `month ${month}`);
    assert.equal(calendar.contains(3), false);
    const [sow, harvest] = calendar.entries;
    assert.deepEqual(
      calendar.windows(sow).map((item) => item.id),
      ['winter'],
    );
    assert.equal(calendar.contains(1, sow), true);
    assert.equal(calendar.contains(7, sow), false);
    assert.equal(calendar.contains(7, harvest), true);
  },
);

test(
  'a variety’s own depth replaces its crop’s for its own planting method only',
  { todo: 'red: one calendar lookup (Stage 6)' },
  () => {
    const depth = (id, method, values = {}) => ({
      id,
      version: 1,
      crop_id: 'crop',
      cultivar_id: null,
      planting_method: method,
      depth_cm: 2,
      notes: '',
      ...values,
    });
    const data = {
      plant_depths: [
        depth('crop-seed', 'seed'),
        depth('crop-plant', 'plant'),
        depth('variety-seed', 'seed', { cultivar_id: 'variety' }),
        depth('other-variety', 'seed', { cultivar_id: 'other' }),
        depth('other-crop', 'seed', { crop_id: 'other' }),
      ],
    };
    const ids = (cultivarId) => model.effectiveDepths(data, 'crop', cultivarId).map((item) => item.id);
    assert.deepEqual(ids('variety'), ['crop-plant', 'variety-seed']);
    assert.deepEqual(ids(undefined), ['crop-seed', 'crop-plant']);
    assert.deepEqual(ids('unknown'), ['crop-seed', 'crop-plant']);
  },
);
