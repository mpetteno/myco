import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { areaPlan, rows, broadcast } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/work-calendar.ts', 'work-model');
after(cleanupModules);

const task = (values = {}) => ({
  id: 'task',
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

const event = (values = {}) => ({
  id: 'event',
  gardenId: 'garden',
  date: '2026-11-25',
  title: 'Watered',
  notes: 'Done',
  bedId: 'bed',
  bedName: 'Recorded herbs',
  kind: 'bed',
  status: 'completed',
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

test('work calendar derives overdue status without changing task status or automatically completing anything', () => {
  const source = [task(), task({ id: 'cancelled', status: 'cancelled' })],
    before = structuredClone(source);
  assert.equal(model.combineWork(source, [], '2026-11-24')[0].status, 'cancelled');
  const rows = model.combineWork(source, [], '2026-11-25');
  assert.equal(rows.find((r) => r.id === 'task:task').status, 'overdue');
  assert.deepEqual(source, before);
  assert.equal(model.combineWork([task()], [], '2026-11-24')[0].status, 'planned');
});

test('linked task completion appears once and uses corrected frozen history metadata, preserving planned date', () => {
  const completed = task({
    status: 'completed',
    completedDate: '2026-11-25',
    completedNotes: 'Old completion',
    completionEventId: 'event',
  });
  const entries = model.combineWork(
    [completed],
    [event({ date: '2026-11-26', title: 'Corrected', notes: 'Corrected notes' }), event({ id: 'independent' })],
  );
  assert.equal(entries.length, 2);
  const row = entries.find((r) => r.task);
  assert.equal(row.date, '2026-11-26');
  assert.equal(row.title, 'Corrected');
  assert.equal(row.notes, 'Corrected notes');
  assert.equal(row.plannedDate, '2026-11-24');
  assert.equal(row.bedName, 'Recorded herbs');
  assert.equal(entries.filter((r) => r.event?.id === 'event').length, 1);
});

test('removed completed records leave completed task metadata without a history link; unlinked deleted records remain absent', () => {
  const done = task({ status: 'completed', completedDate: '2026-11-25', completionEventId: 'event' });
  const entries = model.combineWork([done], [event({ deleted: true }), event({ id: 'removed', deleted: true })]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].status, 'completed');
  assert.equal(entries[0].historyRemoved, true);
  assert.equal(entries[0].event, undefined);
});

test('garden, bed, status, activity and date filters compose, including empty scope and overdue across months', () => {
  const entries = model.combineWork(
    [
      task({ plannedDate: '2026-10-01' }),
      task({ id: 'future', plannedDate: '2026-12-01' }),
      task({ id: 'other', gardenId: 'other', activityType: 'harvest' }),
      task({ id: 'cancelled', status: 'cancelled' }),
    ],
    [event()],
    '2026-11-24',
  );
  assert.equal(model.filterWork(entries, filters()).length, 1);
  assert.equal(model.filterWork(entries, filters({ status: 'overdue', allDates: true }))[0].task.id, 'task');
  assert.equal(model.filterWork(entries, filters({ gardenIds: ['other'], activity: 'harvest' })).length, 1);
  assert.equal(
    model.filterWork(entries, filters({ bed: 'garden:bed', status: 'completed', day: '2026-11-25' })).length,
    1,
  );
  assert.equal(model.filterWork(entries, filters({ gardenIds: [] })).length, 0);
  assert.equal(model.filterWork(entries, filters({ status: 'cancelled' })).length, 1);
});

test('task validation accepts date-only leap days and bounded titles; rejects impossible dates and unknown activity types', () => {
  assert.equal(model.validateTask(task({ plannedDate: '2028-02-29' })), null);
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
    assert.ok(model.validateTask(task(changes)));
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
  const result = model.generateTaskWork(current, { bedId: bed.id, activity: 'planting' });
  assert.match(result.workRecap, /Herbs.*100 × 200 cm/);
  assert.match(result.workItems[0].text, /Plant 12 Type A plants/);
  assert.equal(result.workItems[0].done, false);
  assert.deepEqual(current, before);
  current.beds[0].areaPlan = areaPlan(broadcast({ widthCm: 50 }));
  const sow = model.generateTaskWork(current, { bedId: '', activity: 'planting' });
  assert.match(sow.workRecap, /Green manure mix · 13 g/);
  assert.match(sow.workItems[0].text, /Sow 13 g of Green manure mix/);
});

test('the work recap of a sown area beside rows gives no row plant count', () => {
  const sown = broadcast({ id: 'sown', xCm: 50, widthCm: 50 });
  const garden = {
    id: 'garden',
    name: 'Garden',
    version: 1,
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [{ ...bed, name: 'Herbs', areaPlan: areaPlan(rows({ widthCm: 50 }), sown) }],
  };
  const recap = model.generateTaskWork(garden, { bedId: bed.id, areaId: 'sown', activity: 'planting' }).workRecap;
  assert.match(recap, /Herbs.*100 × 200 cm/);
  assert.doesNotMatch(recap, /row plant/);
  const row = model.generateTaskWork(garden, { bedId: bed.id, areaId: 'area-a', activity: 'planting' }).workRecap;
  assert.match(row, /row plants/);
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
    model.generateTaskWork(garden, { bedId: bed.id, activity: 'mulch' }).workItems[0].text,
    /Straw → Compost.*bottom to top/,
  );
  assert.match(
    model.generateTaskWork(garden, { bedId: bed.id, activity: 'care' }).workItems[0].text,
    /Check.*care needed/,
  );
  assert.match(
    model.generateTaskWork(garden, { bedId: bed.id, activity: 'harvest' }).workItems[0].text,
    /harvest readiness/,
  );
  garden.beds[0].areaPlan = areaPlan(broadcast());
  assert.doesNotMatch(
    model.generateTaskWork(garden, { bedId: '', activity: 'harvest' }).workItems[0].text,
    /harvest.*Green manure/,
  );
  assert.equal(model.generateTaskWork(garden, { bedId: 'missing', activity: 'care' }).workItems.length, 0);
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
  assert.ok(model.validateTask(task({ workRecap: 'x'.repeat(4001), workItems: [] })));
});

test('completed task work and unchecked progress survive history correction and removal', () => {
  const done = task({
    status: 'completed',
    completedDate: '2026-11-25',
    completionEventId: 'event',
    workRecap: 'Original scope',
    workItems: [{ id: 'a', text: 'Plant tomatoes', done: false }],
  });
  const result = model.combineWork([done], [event({ title: 'Corrected', deleted: true })])[0];
  assert.equal(result.status, 'completed');
  assert.equal(result.task.workRecap, 'Original scope');
  assert.equal(result.task.workItems[0].done, false);
});

test('amendment advice checks crop guidance and physically overlapping cover as of preparation', () => {
  const area = rows({ widthCm: 50, lengthCm: 100 });
  const targetBed = { ...bed, areaPlan: areaPlan(area) };
  const scope = model.preparationAmendmentScope(
    { beds: [targetBed] },
    {
      type: 'layout',
      bedId: bed.id,
      areaId: area.id,
      changes: [{ bed: bed.id, area: area.id, facet: 'prepare-area' }],
    },
  );
  const targets = model.amendmentTargets(scope, []);
  const compost = { id: 'compost', name: 'Compost', preparation_kind: 'compost', rate_amount: 1200, rate_unit: 'g' };
  const manure = { id: 'manure', name: 'Manure', preparation_kind: 'manure', rate_amount: 1.2, rate_unit: 'kg' };
  const catalogue = { categories: [compost, manure], rates: [] };
  const care = { crop_id: area.pattern.crop.id, cultivar_id: null, organic_feed_level: 'medium' };
  const recorded = (date, xCm) =>
    event({
      date,
      order: 1,
      document: {
        beds: [
          {
            ...targetBed,
            xCm,
            areaPlan: areaPlan({ ...area, mulch: [{ id: 'compost', material: { ...straw, name: 'Compost' } }] }),
          },
        ],
      },
    });

  assert.equal(model.amendmentAdvice(targets, catalogue, null), undefined);
  assert.equal(
    model.amendmentAdvice(targets, catalogue, { plant_guidance: [{ ...care, organic_feed_level: 'low' }] }),
    undefined,
  );
  const earlier = model.amendmentHistory([recorded('2026-03-05', 100), recorded('2026-03-10', 0)], '2026-03-09');
  const advice = model.amendmentAdvice(targets, catalogue, { plant_guidance: [care] }, earlier);
  assert.equal(advice.category.id, 'compost');
  assert.equal(model.estimatedAmendmentGrams(model.amendmentRate(advice.category), advice.target.bounds), 600);
  const later = model.amendmentHistory([recorded('2026-03-10', 0)], '2026-03-10');
  assert.equal(model.amendmentAdvice(targets, catalogue, { plant_guidance: [care] }, later), undefined);

  const cultivar = { ...area.pattern.crop, cultivarId: 'variety', cultivarName: 'Variety' };
  const cultivarBed = { ...targetBed, areaPlan: areaPlan({ ...area, pattern: { ...area.pattern, crop: cultivar } }) };
  const cultivarTargets = model.amendmentTargets(
    { bed: cultivarBed, wholeBed: false, areas: [{ area: cultivarBed.areaPlan.areas[0], number: 1 }] },
    [],
  );
  const specific = model.amendmentAdvice(
    cultivarTargets,
    catalogue,
    { plant_guidance: [care, { ...care, cultivar_id: cultivar.cultivarId, preparation_category_id: manure.id }] },
    later,
  );
  assert.equal(specific.category.id, 'manure');
  assert.equal(specific.explicit, true);
  assert.equal(model.amendmentRate(manure), 1200);
});

test(
  'a category is an amendment by its kind only, whatever its name',
  { todo: 'red: catalogue entries are no longer recognised by their English name (Stage 6)' },
  () => {
    assert.equal(model.amendmentKind({ id: 'a', name: 'Compost', version: 1 }), undefined);
    assert.equal(
      model.amendmentKind({ id: 'b', name: 'soil amendment', version: 1, preparation_kind: null }),
      undefined,
    );
    assert.equal(model.amendmentKind({ id: 'c', name: 'Humus', version: 1, preparation_kind: 'compost' }), 'compost');
  },
);

test(
  'a compost renamed still counts as organic cover, and a material called compost without the role does not',
  { todo: 'red: catalogue entries are no longer recognised by their English name (Stage 6)' },
  () => {
    const area = rows({ widthCm: 50, lengthCm: 100 });
    const covered = (material) =>
      model.amendmentHistory(
        [
          event({
            date: '2026-03-05',
            order: 1,
            document: { beds: [{ ...bed, areaPlan: areaPlan({ ...area, mulch: [{ id: 'layer', material }] }) }] },
          }),
        ],
        '2026-03-09',
      ).organicCover.length;
    assert.equal(covered({ ...straw, name: 'Humus maturo', role: 'compost' }), 1);
    assert.equal(covered({ ...straw, name: 'Sfalcio di sovescio', role: 'green_manure_cuttings' }), 1);
    assert.equal(covered({ ...straw, name: 'Compost' }), 0);
    assert.equal(covered({ ...straw, name: 'Green manure cuttings' }), 0);
  },
);

test('replacing one amendment suggestion preserves manual work and repeated application preserves progress', () => {
  const original = { id: 'clear', text: 'Clear the bed', done: true };
  const manual = model.addAmendmentTodo([original], 'Apply 200 g of my compost');
  const first = model.addAmendmentTodo(manual, 'Apply 300 g of compost', 'bed-amendment-advice:compost');
  first[2].done = true;
  assert.equal(model.addAmendmentTodo(first, 'Apply 300 g of compost', 'bed-amendment-advice:compost'), first);
  const replacement = model.addAmendmentTodo(first, 'Apply 20 g of fertilizer', 'bed-amendment-advice:fertilizer');
  assert.deepEqual(replacement.slice(0, 2), manual);
  assert.deepEqual(replacement[2], {
    id: 'bed-amendment-advice:fertilizer',
    text: 'Apply 20 g of fertilizer',
    done: false,
  });
});

test('amendment targets include a scheduled transplant once, without counting cleared crop positions', () => {
  const mixed = patternArea();
  const [cleared] = mixed.pattern.entries.map((entry) => entry.crop);
  const area = { ...mixed, occupiedPlantPositions: [] };
  const targetBed = { ...bed, areaPlan: patternPlan(area) };
  const scope = model.preparationAmendmentScope(
    { beds: [targetBed] },
    {
      type: 'layout',
      bedId: bed.id,
      areaId: area.id,
      changes: [{ facet: 'prepare-area', bed: bed.id, area: area.id, before: area, after: area }],
    },
  );
  const batch = {
    type: 'transplant',
    transplantBatch: { source: 'external', seedbedCount: 0 },
    seedbedPlan: [
      {
        crop: cleared,
        sources: [{ bedId: bed.id, areaId: area.id }],
      },
    ],
  };
  assert.deepEqual(model.amendmentTargets(scope, [])[0].crops, []);
  assert.deepEqual(model.amendmentTargets(scope, [batch, batch])[0].crops, [{ crop: cleared, transplant: true }]);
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

  const planting = model.generateTaskWork(garden, { bedId: '', activity: 'planting' }, { ...language, display });
  assert.match(planting.workRecap, /^My garden · 1 proda/m);
  assert.match(planting.workItems[0].text, /^Pianta \d+ piante di Basilico in My bed · Area 1/);
  const sow = model.generateTaskWork(
    garden,
    { bedId: bed.id, activity: 'planting', areaId: sowing.id },
    { ...language, display },
  );
  assert.deepEqual(
    sow.workItems.map((item) => item.text),
    ['Semina 6 g di Miscela da sovescio in My bed · Area 2 (0,5 m²).'],
  );
  assert.doesNotMatch(sow.workRecap, /Basilico/);
  assert.equal(model.validateWork(sow.workRecap, sow.workItems, language.t), null);
  assert.equal(model.validateTask(task({ plannedDate: '' }), language.t), 'Scegli una data prevista valida.');
  assert.deepEqual(garden, original);
});
