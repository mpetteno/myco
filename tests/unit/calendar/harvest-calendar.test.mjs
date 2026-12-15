import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';

const { harvestMatches, harvestSnapshotsByDay } = await loadModule(
  'tests/support/modules/work-calendar.ts',
  'harvest-calendar-model',
);

after(cleanupModules);

const garden = { id: 'garden', name: 'Garden', location: { countryCode: 'IT', regionCode: 'IT-25' } };
const date = '2026-12-10';
const early = { ...snapshot, cultivarId: 'early', cultivarName: 'Early', cultivarVersion: 1 };
const late = { ...snapshot, cultivarId: 'late', cultivarName: 'Late', cultivarVersion: 1 };

const entry = (id, cultivar_id = null, plant_type_id = snapshot.id) => ({
  id,
  plant_type_id,
  cultivar_id,
  calendar_profile_id: 'regional',
  activity: 'harvest',
  planting_method: 'seed',
});

const window = (calendar_entry_id, start_month, end_month) => ({ calendar_entry_id, start_month, end_month });

const references = {
  calendar_profiles: [{ id: 'regional' }],
  calendar_coverage: [{ country_code: 'IT', region_code: 'IT-25', calendar_profile_id: 'regional' }],
  plant_calendar_entries: [entry('parent'), entry('early-entry', early.cultivarId), entry('other', null, 'crop-a')],
  calendar_windows: [window('parent', 12, 1), window('early-entry', 11, 11), window('other', 12, 1)],
  mulch_categories: [{ id: 'living-category', code: 'living' }],
};

test('seasonal matches preserve cultivar overrides, mixed crops and both growing roles across beds', () => {
  const living = {
    id: 'old-mulch',
    categoryId: 'living-category',
    plantTypeId: late.id,
    cultivarId: late.cultivarId,
    name: 'Late mulch',
    version: 1,
    notes: '',
  };
  const mixed = patternArea();
  mixed.pattern.entries[1].plant = late;
  const beds = [
    { ...bed, id: 'mixed', name: 'Mixed', areaPlan: patternPlan(mixed) },
    {
      ...bed,
      id: 'broadcast',
      name: 'Broadcast',
      areaPlan: areaPlan(broadcast({ purpose: 'crop', sowing: { kind: 'crop', plant: late } })),
    },
    {
      ...bed,
      id: 'rows',
      name: 'Rows',
      areaPlan: areaPlan(
        rows({
          plant: early,
          mulch: [
            { id: 'living', material: living },
            { id: 'straw', material: straw },
          ],
        }),
      ),
    },
    { ...bed, id: 'cover', areaPlan: areaPlan(broadcast()) },
  ];
  const record = { date, document: { beds } };
  const simplify = (matches) =>
    matches.map((match) => [
      match.role,
      match.role === 'crop' ? (match.plant.cultivarId ?? match.plant.id) : match.material.id,
      match.beds.map((location) => location.id),
    ]);
  assert.deepEqual(simplify(harvestMatches(garden, record, 12, references)), [
    ['crop', 'crop-a', ['mixed']],
    ['crop', 'late', ['mixed', 'broadcast']],
    ['mulch', 'old-mulch', ['rows']],
  ]);
  assert.deepEqual(
    simplify(harvestMatches(garden, record, 1, references)),
    simplify(harvestMatches(garden, record, 12, references)),
  );
  assert.deepEqual(simplify(harvestMatches(garden, record, 11, references)), [['crop', 'early', ['rows']]]);
  assert.deepEqual(harvestMatches(garden, record, 2, references), []);
  assert.deepEqual(
    harvestMatches({ ...garden, location: { countryCode: 'IT', regionCode: 'IT-62' } }, record, 12, references),
    [],
  );
});

test('daily snapshot selection honors record order, removals, separate gardens and today’s future cutoff', () => {
  const event = (id, date, values = {}) => ({
    id,
    date,
    gardenId: garden.id,
    order: 1,
    status: 'completed',
    deleted: false,
    ...values,
  });
  const events = [
    event('removed plants', '2026-12-05', { order: 4 }),
    event('first', '2026-12-02'),
    event('same day correction', '2026-12-02', { order: 2 }),
    event('deleted', '2026-12-06', { deleted: true }),
    event('planned', '2026-12-07', { status: 'planned' }),
    event('future record', '2026-12-15'),
    event('elsewhere', '2026-12-03', { gardenId: 'other' }),
  ];
  const days = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-20'];
  const snapshots = harvestSnapshotsByDay([garden.id, 'other'], events, days, date);
  assert.deepEqual(
    [...snapshots.values()].map((records) => records.map((record) => record.id)),
    [
      [],
      ['same day correction'],
      ['same day correction', 'elsewhere'],
      ['removed plants', 'elsewhere'],
      ['removed plants', 'elsewhere'],
    ],
  );
});
