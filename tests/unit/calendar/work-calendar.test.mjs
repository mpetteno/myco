import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { areaPlan, rows, broadcast } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/work-calendar.ts', 'work-model');
after(cleanupModules);

const activity = (values = {}) => ({
  id: 'planned',
  gardenId: 'garden',
  bedId: 'bed',
  bedName: 'Herbs',
  activityType: 'care',
  plannedDate: '2026-11-24',
  title: 'Water herbs',
  notes: 'Plan',
  status: 'planned',
  version: 1,
  order: 1,
  ...values,
});

const record = (values = {}) => ({
  id: 'record',
  gardenId: 'garden',
  date: '2026-11-25',
  title: 'Watered',
  notes: 'Done',
  bedId: 'bed',
  bedName: 'Recorded herbs',
  kind: 'bed',
  deleted: false,
  ...values,
});

const filters = (values = {}) => ({
  gardenIds: ['garden'],
  bed: '',
  status: '',
  activity: '',
  month: '2026-11',
  day: '',
  allDates: false,
  ...values,
});

test('work calendar derives overdue status without changing activity status or automatically completing anything', () => {
  const source = [activity(), activity({ id: 'cancelled', status: 'cancelled' })],
    before = structuredClone(source);
  assert.equal(model.combineWork(source, [], '2026-11-24')[0].status, 'cancelled');
  const rows = model.combineWork(source, [], '2026-11-25');
  assert.equal(rows.find((r) => r.id === 'work:planned').status, 'overdue');
  assert.deepEqual(source, before);
  assert.equal(model.combineWork([activity()], [], '2026-11-24')[0].status, 'planned');
});

test('a day lists its records in the order recorded, then the work without one, whatever their numbers', () => {
  const day = '2026-11-25';
  const work = (id, order, values) =>
    activity({ id, order, plannedDate: day, completedDate: day, status: 'completed', ...values });
  const entries = model.combineWork(
    [work('sowing', 1), work('linked', 9, { completionRecordId: 'later' }), work('loss', 40)],
    [record({ id: 'earlier', order: 20 }), record({ id: 'later', order: 21 })],
    day,
  );
  assert.deepEqual(
    entries.map((entry) => entry.id),
    ['record:earlier', 'work:linked', 'work:sowing', 'work:loss'],
  );
});

test('linked activity completion appears once and uses corrected frozen history metadata, preserving planned date', () => {
  const completed = activity({
    status: 'completed',
    completedDate: '2026-11-25',
    completedNotes: 'Old completion',
    completionRecordId: 'record',
  });
  const entries = model.combineWork(
    [completed],
    [record({ date: '2026-11-26', title: 'Corrected', notes: 'Corrected notes' }), record({ id: 'independent' })],
  );
  assert.equal(entries.length, 2);
  const row = entries.find((r) => r.activity);
  assert.equal(row.date, '2026-11-26');
  assert.equal(row.title, 'Corrected');
  assert.equal(row.notes, 'Corrected notes');
  assert.equal(row.plannedDate, '2026-11-24');
  assert.equal(row.bedName, 'Recorded herbs');
  assert.equal(entries.filter((r) => r.record?.id === 'record').length, 1);
});

test('removed completed records leave completed activity metadata without a history link; unlinked deleted records remain absent', () => {
  const done = activity({ status: 'completed', completedDate: '2026-11-25', completionRecordId: 'record' });
  const entries = model.combineWork(
    [done],
    [record({ deleted: true }), record({ id: 'removed', deleted: true })],
    '2026-11-25',
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].status, 'completed');
  assert.equal(entries[0].historyRemoved, true);
  assert.equal(entries[0].record, undefined);
});

test('garden, bed, status, activity and date filters compose, including empty scope and overdue across months', () => {
  const entries = model.combineWork(
    [
      activity({ plannedDate: '2026-10-01' }),
      activity({ id: 'future', plannedDate: '2026-12-01' }),
      activity({ id: 'other', gardenId: 'other', activityType: 'harvest' }),
      activity({ id: 'cancelled', status: 'cancelled' }),
    ],
    [record()],
    '2026-11-24',
  );
  assert.equal(model.filterWork(entries, filters()).length, 1);
  assert.equal(model.filterWork(entries, filters({ status: 'overdue', allDates: true }))[0].activity.id, 'planned');
  assert.equal(model.filterWork(entries, filters({ gardenIds: ['other'], activity: 'harvest' })).length, 1);
  assert.equal(
    model.filterWork(entries, filters({ bed: 'garden:bed', status: 'completed', day: '2026-11-25' })).length,
    1,
  );
  assert.equal(model.filterWork(entries, filters({ gardenIds: [] })).length, 0);
  assert.equal(model.filterWork(entries, filters({ status: 'cancelled' })).length, 1);
});

test('activity validation accepts date-only leap days and bounded titles; rejects impossible dates and unknown activity types', () => {
  assert.equal(model.validateActivity(activity({ plannedDate: '2028-02-29' })), null);
  for (const changes of [
    { plannedDate: '2027-02-29' },
    { plannedDate: '2026-04-31' },
    { plannedDate: '2026-11-24T00:00:00Z' },
    { plannedDate: '0000-01-01' },
    { title: ' ' },
    { title: 'x'.repeat(121) },
    { notes: 'x'.repeat(2001) },
    { activityType: 'unknown' },
    { gardenId: '' },
  ])
    assert.ok(model.validateActivity(activity(changes)));
});

test('generated planting work describes saved row and broadcast quantities without mutating the garden', () => {
  const current = {
      id: 'garden',
      name: 'Garden',
      version: 1,
      dimensions: { widthCm: 500, lengthCm: 500 },
      beds: [{ ...bed, name: 'Herbs', areaPlan: areaPlan(rows()) }],
    },
    before = structuredClone(current);
  const result = model.generateActivityWork(current, { bedId: bed.id, activity: 'planting' });
  assert.equal(result.workRecap, '');
  assert.match(
    result.workItems[0].text,
    /^Plant 12 Type A plants in Herbs · Area 1\. In \d+ rows .+ apart, one plant every/,
  );
  assert.equal(result.workItems[0].done, false);
  assert.deepEqual(current, before);
  current.beds[0].areaPlan = areaPlan(broadcast({ widthCm: 50 }));
  const sow = model.generateActivityWork(current, { bedId: '', activity: 'planting' });
  assert.match(sow.workItems[0].text, /Sow 13 g of Green manure mix/);
});

test('generated planting work names the format planted in each area', () => {
  const f1 = { ...snapshot, format: 'F1' };
  const sown = broadcast({
    id: 'sown',
    xCm: 50,
    widthCm: 50,
    purpose: 'crop',
    sowing: { kind: 'crop', crop: { ...snapshot, format: 'Standard' } },
  });
  const garden = {
    id: 'garden',
    name: 'Garden',
    version: 1,
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [{ ...bed, name: 'Herbs', areaPlan: areaPlan(rows({ widthCm: 50, crop: f1 }), sown) }],
  };
  const work = model.generateActivityWork(garden, { bedId: bed.id, activity: 'planting' });
  assert.match(work.workItems[0].text, /Plant \d+ Type A \(F1\) plants/);
  assert.match(work.workItems[1].text, /of Type A \(Standard\)/);
});

test('the work of one area names only what grows there', () => {
  const sown = broadcast({ id: 'sown', xCm: 50, widthCm: 50 });
  const garden = {
    id: 'garden',
    name: 'Garden',
    version: 1,
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [{ ...bed, name: 'Herbs', areaPlan: areaPlan(rows({ widthCm: 50 }), sown) }],
  };
  const items = (areaId) =>
    model.generateActivityWork(garden, { bedId: bed.id, areaId, activity: 'planting' }).workItems;
  // The lines are saved with the mark of the area's number, and shown with the number the work keeps.
  const shown = (areaId, number) => model.withAreaNumbers(items(areaId)[0].text, number);
  assert.equal(items('sown').length, 1);
  assert.match(shown('sown', '2'), /^Sow .* in Herbs · Area 2/);
  assert.match(items('sown')[0].text, /^Sow .* in Herbs · Area \{#\}/);
  assert.equal(items('area-a').length, 1);
  assert.match(shown('area-a', '1'), /^Plant .* in Herbs · Area 1/);
});

test('mulch that a whole bed shares is one item, over the surface of all its areas', () => {
  const mulched = (id, xCm, layer) => rows({ id, xCm, widthCm: 50, mulch: [{ id: `layer-${id}`, ...layer }] });
  const gardenWith = (other) => ({
    id: 'garden',
    name: 'Garden',
    version: 1,
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [
      { ...bed, name: 'Herbs', areaPlan: areaPlan(mulched('a', 0, { material: straw }), mulched('b', 50, other)) },
    ],
  });
  const items = (other) =>
    model
      .generateActivityWork(gardenWith(other), { bedId: bed.id, activity: 'mulch' })
      .workItems.map(({ text }) => text);
  const [whole, ...none] = items({ material: straw });
  assert.deepEqual(none, []);
  assert.match(whole, /^Apply mulch in Herbs: Straw, covering 2\s?m²/);
  assert.equal(items({ material: { ...straw, id: 'film', name: 'Film' } }).length, 2);
});

test('generated mulch preserves layer order and care/harvest ask for review rather than inventing treatment or readiness', () => {
  const garden = {
    id: 'g',
    name: 'Garden',
    version: 1,
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [
      {
        ...bed,
        areaPlan: areaPlan(
          rows({
            mulch: [
              { id: 'layer', material: straw },
              { id: 'layer2', material: { ...straw, name: 'Compost' } },
            ],
          }),
        ),
      },
    ],
  };
  assert.match(
    model.generateActivityWork(garden, { bedId: bed.id, activity: 'mulch' }).workItems[0].text,
    /Straw → Compost.*bottom to top/,
  );
  assert.match(
    model.generateActivityWork(garden, { bedId: bed.id, activity: 'care' }).workItems[0].text,
    /Check.*care needed/,
  );
  assert.match(
    model.generateActivityWork(garden, { bedId: bed.id, activity: 'harvest' }).workItems[0].text,
    /harvest readiness/,
  );
  garden.beds[0].areaPlan = areaPlan(broadcast());
  assert.deepEqual(model.generateActivityWork(garden, { bedId: '', activity: 'harvest' }).workItems, []);
  assert.equal(model.generateActivityWork(garden, { bedId: 'missing', activity: 'care' }).workItems.length, 0);
});

test('work validation enforces lengths and unique checklist identities while empty legacy checklists remain valid', () => {
  const item = { id: 'item', text: 'Water if needed', done: false };
  assert.equal(model.validateWork('', []), null);
  assert.equal(model.validateWork('Recap', [item]), null);
  for (const entries of [
    [item, item],
    [{ ...item, text: ' ' }],
    [{ ...item, done: 1 }],
    [{ ...item, text: 'x'.repeat(501) }],
    [{ ...item, layout: {} }],
    Array.from({ length: 101 }, (_, i) => ({ ...item, id: String(i) })),
  ])
    assert.ok(model.validateWork('Recap', entries));
  assert.ok(model.validateActivity(activity({ workRecap: 'x'.repeat(4001), workItems: [] })));
});

test('the work written for an activity is its recap and list, each empty where none is written', () => {
  const item = { id: 'item', text: 'Water', done: false };
  assert.deepEqual(model.writtenWork({}), { workRecap: '', workItems: [] });
  assert.deepEqual(model.writtenWork({ title: 'Sow', workRecap: 'Recap', workItems: [item] }), {
    workRecap: 'Recap',
    workItems: [item],
  });
});

test('completed activity work and unchecked progress survive history correction and removal', () => {
  const done = activity({
    status: 'completed',
    completedDate: '2026-11-25',
    completionRecordId: 'record',
    workRecap: 'Original scope',
    workItems: [{ id: 'a', text: 'Plant tomatoes', done: false }],
  });
  const result = model.combineWork([done], [record({ title: 'Corrected', deleted: true })], '2026-11-25')[0];
  assert.equal(result.status, 'completed');
  assert.equal(result.activity.workRecap, 'Original scope');
  assert.equal(result.activity.workItems[0].done, false);
});

test('Italian work uses saved catalogue translations, quantities and scope without changing the saved plan', () => {
  const row = rows();
  const sowing = broadcast({ id: 'sowing', widthCm: 50, lengthCm: 100, xCm: 100 });
  const garden = {
    id: 'g',
    name: 'My garden',
    version: 1,
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [{ ...bed, widthCm: 150, name: 'My bed', areaPlan: areaPlan(row, sowing) }],
  };
  const original = structuredClone(garden);
  const language = model.createI18n('it-IT');
  const display = model.catalogueText(
    {
      ...model.emptyTranslations,
      translations: [
        {
          entity: 'crops',
          entry_id: row.pattern.crop.id,
          locale: 'it',
          version: 1,
          source_version: 1,
          source_fields: { name: row.pattern.crop.name },
          fields: { name: 'Basilico' },
        },
        {
          entity: 'seed_mixtures',
          entry_id: sowing.sowing.mixture.id,
          locale: 'it',
          version: 1,
          source_version: 1,
          source_fields: { name: sowing.sowing.mixture.name },
          fields: { name: 'Miscela da sovescio' },
        },
      ],
    },
    language.locale,
  );

  const planting = model.generateActivityWork(garden, { bedId: '', activity: 'planting' }, { ...language, display });
  assert.match(
    planting.workItems[0].text,
    /^Pianta \d+ piante di Basilico in My bed · Area 1\. In \d+ file a .+ l’una dall’altra, una pianta ogni/,
  );
  const sow = model.generateActivityWork(
    garden,
    { bedId: bed.id, activity: 'planting', areaId: sowing.id },
    { ...language, display },
  );
  assert.deepEqual(
    sow.workItems.map((item) => model.withAreaNumbers(item.text, '2')),
    ['Semina 6 g di Miscela da sovescio in My bed · Area 2 (0,5 m²).'],
  );
  assert.deepEqual(
    sow.workItems.map((item) => item.text),
    ['Semina 6 g di Miscela da sovescio in My bed · Area {#} (0,5 m²).'],
    'saved with the mark of the number, which the work keeps as data',
  );
  assert.equal(model.validateWork(sow.workRecap, sow.workItems), null);
  assert.deepEqual(model.validateActivity(activity({ plannedDate: '' })), {
    key: 'activity.invalidDate',
    field: 'date',
  });
  assert.deepEqual(garden, original);
});
