/*
 * What is offered to grow next on a piece of ground: green manure makes no rotation wait, a crop
 * counts from a tenth of the ground, a crop already there is not set against itself, and ground
 * sown broadcast can take rows or be scattered again.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import {
  area,
  bed,
  bounds,
  crop,
  cropSnapshot,
  entry,
  input,
  plan,
  record,
  references,
  rotation,
  window,
} from '../../support/fixtures/advice.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { suggest, groundHistory, rotationGround, rotationReasons } = await loadModule(
  'tests/unit/advice/suggestion-modules.ts',
  'next-crop',
);

after(cleanupModules);

const broadcast = (crop, purpose = 'green_manure') =>
  area({ kind: 'broadcast', purpose, sowing: { kind: 'crop', crop }, density: 10, densityUnit: 'g_m2' });

const seen = (id, familyId, values = {}) => ({
  ...bounds,
  crop: cropSnapshot(id, familyId),
  greenManure: false,
  since: '2025-05-01',
  lastDate: '2025-05-01',
  endedAt: '2025-09-01',
  recordId: id,
  order: 1,
  ...values,
});

// The catalogue offering one crop of a family, with its calendar in season on the fixture's date.
const offering = (id, familyId, values = {}) => ({
  catalogue: {
    families: [{ ...crop(familyId), id: familyId }],
    crops: [{ ...crop(id, familyId), ...values }],
    cultivars: [],
    rules: [],
  },
  references: references({
    plant_calendar_entries: [entry({ crop_id: id })],
    plant_guidance: [{ id: 'care', version: 1, crop_id: id, cultivar_id: null, rotation_years: 3 }],
  }),
});

const only = (options) => suggest(input(options)).candidates[0];

// The same offering, whose reference tables say of the family, by its id, whether its green
// manure is noted before its own crops: the tick of the family in the catalogue.
const ticked = (options, tick = { greenManureNote: true }) => ({
  ...options,
  references: {
    ...options.references,
    plantCatalogue: {
      ...options.catalogue,
      families: options.catalogue.families.map((family) => ({ ...family, ...tick })),
    },
  },
});

const manureNotes = (options) => only(options).reasons.filter((reason) => reason.code === 'suggestions.manureFamily');

// What the ground had: a tomato, then a vetch sown broadcast as green manure.
function afterGreenManure() {
  const tomato = area({ crop: cropSnapshot('tomato', 'nightshades') });
  const vetch = broadcast(cropSnapshot('vetch', 'legumes'));
  return groundHistory(
    [
      record('1', '2025-05-01', [bed({ areaPlan: plan(tomato) })]),
      record('2', '2025-10-01', [bed({ areaPlan: plan(vetch) })]),
    ],
    '2026-11-18',
  );
}

test('the history of a ground says which of its crops was a green manure', () => {
  assert.deepEqual(
    afterGreenManure().map((observation) => [observation.crop.id, observation.greenManure]),
    [
      ['tomato', false],
      ['vetch', true],
    ],
  );
});

test('the vegetable before a green manure still counts for the wait', () => {
  const pepper = only({ ...offering('pepper', 'nightshades'), history: afterGreenManure() });
  const wait = pepper.reasons.find((reason) => reason.code === 'suggestions.rotationInterval');
  assert.deepEqual([wait.values.crop, wait.values.percent, wait.caution], ['tomato', 100, true]);
});

test('a green manure makes no wait for a crop of its family', () => {
  const bean = only({ ...offering('bean', 'legumes'), history: afterGreenManure() });
  assert.deepEqual(
    bean.reasons.filter((reason) => reason.caution),
    [],
  );
});

test('an earlier crop is a reason only from a tenth of the ground', () => {
  const options = offering('pepper', 'nightshades');
  const waits = (widthCm) =>
    only({ ...options, history: [seen('tomato', 'nightshades', { widthCm })] }).reasons.filter(
      (reason) => reason.caution,
    );
  assert.deepEqual(waits(9), []);
  assert.deepEqual(
    waits(10).map((reason) => [reason.code, reason.values.percent]),
    [['suggestions.rotationInterval', 10]],
  );
});

test('a crop after a green manure of its own family carries a note, not a warning, where the family asks for one', () => {
  const history = [seen('mustard', 'crucifers', { greenManure: true })];
  const cabbage = only({ ...ticked(offering('cabbage', 'crucifers')), history });
  assert.deepEqual(
    cabbage.reasons.filter((reason) => reason.caution),
    [],
  );
  const [note] = cabbage.reasons.filter((reason) => reason.code === 'suggestions.manureFamily');
  assert.equal(note.note, true);
  assert.deepEqual(note.values, { family: 'crucifers', percent: 100 });
});

test('the note follows the tick of the family in the catalogue, not the name of the family', () => {
  // Named as the brassicas are, and not ticked: no note.
  const mustard = [seen('mustard', 'Brassicaceae', { greenManure: true })];
  const brassicas = offering('cabbage', 'Brassicaceae');
  assert.deepEqual(manureNotes({ ...brassicas, history: mustard }), [], 'the catalogue was read without its families');
  assert.deepEqual(manureNotes({ ...ticked(brassicas, { greenManureNote: false }), history: mustard }), []);
  assert.deepEqual(manureNotes({ ...ticked(brassicas, {}), history: mustard }), [], 'a family that does not say');
  assert.equal(manureNotes({ ...ticked(brassicas), history: mustard }).length, 1);
  // Any other family that is ticked is noted the same way.
  const vetch = [seen('vetch', 'legumes', { greenManure: true })];
  assert.equal(manureNotes({ ...ticked(offering('bean', 'legumes')), history: vetch }).length, 1);
  // The tick is of the family of the green manure, and says nothing of a crop of another family.
  assert.deepEqual(manureNotes({ ...ticked(offering('bean', 'legumes')), history: mustard }), []);
  // The family of the earlier crop is found by its id: a family of the same name under another id is another family.
  const renamed = ticked(brassicas);
  renamed.references.plantCatalogue.families[0].id = 'another';
  assert.deepEqual(manureNotes({ ...renamed, history: mustard }), []);
});

test('without the reference tables a green manure of the same family carries no note', () => {
  const history = [seen('mustard', 'crucifers', { greenManure: true })];
  const ground = rotationGround(history, [bounds], '2026-11-18');
  const cabbage = cropSnapshot('cabbage', 'crucifers');
  const { references } = ticked(offering('cabbage', 'crucifers'));
  assert.deepEqual(
    rotationReasons(references, ground, cabbage).map((reason) => reason.code),
    ['suggestions.manureFamily'],
  );
  assert.deepEqual(rotationReasons(null, ground, cabbage), []);
});

test('the mixture an area of green manure is sown with is marked, in a group of its own', () => {
  const vetch = cropSnapshot('vetch', 'legumes');
  const sown = {
    id: 'mix',
    name: 'Autumn mix',
    notes: '',
    version: 1,
    components: [{ crop: vetch, percentage: 100 }],
  };
  const manure = area({
    kind: 'broadcast',
    purpose: 'green_manure',
    density: 10,
    densityUnit: 'g_m2',
    sowing: { kind: 'mixture', mixture: sown },
  });
  const catalogue = input().catalogue;
  catalogue.crops = [{ ...crop('vetch'), familyId: 'family' }];
  const components = [{ cropId: 'vetch', cultivarId: null, percentage: 100 }];
  const mixtures = [
    { ...sown, id: 'other', name: 'Another mix', components },
    { ...sown, components },
  ];
  const { groups } = suggest(input({ plan: plan(manure), catalogue, mixtures }));
  assert.deepEqual(
    groups.manure.map(({ id, planned }) => [id, !!planned]),
    [
      ['mixture:mix', true],
      ['mixture:other', false],
    ],
  );
  // The crops offered are not marked for being in the mixture, and no group of crops holds a mixture.
  const crops = [...groups.recommended, ...groups.toTry, ...groups.fine, ...groups.avoid];
  assert.deepEqual(
    crops.map(({ id, planned }) => [id, !!planned]),
    [['vetch', false]],
  );
});

test('what follows a green manure is told without naming the crops of its mixture', () => {
  const history = [
    seen('mustard', 'Brassicaceae', { greenManure: true }),
    seen('radish', 'Brassicaceae', { greenManure: true }),
  ];
  const options = ticked(offering('cabbage', 'Brassicaceae'));
  options.references.rotation_rules = [
    rotation({
      current_family_id: null,
      current_crop_id: 'cabbage',
      previous_family_id: 'Brassicaceae',
      relationship: 'favourable_after',
    }),
  ];
  const favoured = only({ ...options, history }).reasons.filter(({ code }) => code === 'suggestions.manureGood');
  assert.deepEqual(
    favoured.map(({ crop, values }) => [crop, values.notes]),
    [[undefined, '']],
  );
  const noted = only({ ...ticked(offering('cabbage', 'Brassicaceae')), history }).reasons.filter(
    ({ code }) => code === 'suggestions.manureFamily',
  );
  assert.equal(noted.length, 1, 'two crops of the family in one mixture say it once');
  assert.deepEqual([noted[0].crop, noted[0].values.crop], [undefined, undefined]);
});

// The crop the catalogue offers, as the draft has it in the area now, after two plantings of it.
function draftCrop() {
  const options = offering('crop', 'family');
  const history = [
    // An earlier planting of it, gone before this one.
    seen('crop', 'family', { since: '2024-03-01', lastDate: '2024-03-01', endedAt: '2024-09-01', recordId: 'earlier' }),
    seen('crop', 'family', { since: '2026-09-01', lastDate: '2026-09-01', endedAt: '2026-10-01', recordId: 'first' }),
    seen('crop', 'family', { since: '2026-10-01', lastDate: '2026-10-01', endedAt: undefined, recordId: 'now' }),
  ];
  return suggest(input({ ...options, history })).candidates[0];
}

test('the crop the draft has in the area is marked', () => {
  assert.equal(draftCrop().planned, true);
});

test('the crop the draft has in the area is weighed as the next one, against every planting of it', () => {
  assert.deepEqual(draftCrop().reasons.find((reason) => reason.code === 'suggestions.rotationInterval').sourceIds, [
    'earlier',
    'first',
    'now',
  ]);
});

test('ground sown broadcast takes a crop in rows or scattered again; a crop without distances is only scattered', () => {
  const sown = plan(broadcast(cropSnapshot('vetch', 'legumes')));
  const spaced = only({ ...offering('bean', 'legumes'), plan: sown });
  assert.deepEqual([spaced.action.sowing, spaced.scatter.sowing], ['rows', 'broadcast']);
  const bare = offering('oat', 'grasses', { plantSpacingCm: null, rowSpacingCm: null });
  bare.catalogue.families[0] = { ...bare.catalogue.families[0], plantSpacingCm: null, rowSpacingCm: null };
  const oat = only({ ...bare, plan: sown });
  assert.deepEqual([oat.action.sowing, oat.scatter], ['broadcast', undefined]);
  const rows = only({ ...offering('bean', 'legumes') });
  assert.deepEqual([rows.action.sowing, rows.scatter], [undefined, undefined]);
});

test('over a stretch of months, a crop is in season when any of them is', () => {
  const data = references({ calendar_windows: [window({ start_month: 5, end_month: 5 })] });
  const at = (months) => only({ references: data, date: '2027-02-01', months }).season;
  assert.equal(at([2, 3, 4, 5, 6]), 'now');
  assert.equal(at([7, 8, 9]), 'outside');
  assert.equal(at(undefined), 'outside');
});

test('the story of a ground tells what was there by year and the families to wait for, not what is there', () => {
  const options = offering('pepper', 'nightshades');
  // The tomato that grew there waits three years, whatever another crop of its family asks.
  options.references.plant_guidance = [
    { id: 't', version: 1, crop_id: 'tomato', cultivar_id: null, rotation_years: 3 },
    { id: 'p', version: 1, crop_id: 'pepper', cultivar_id: null, rotation_years: 7 },
  ];
  const history = [
    seen('tomato', 'nightshades', { lastDate: '2025-08-01' }),
    seen('vetch', 'legumes', { greenManure: true, lastDate: '2025-11-01', recordId: 'vetch' }),
    seen('onion', 'lilies', {
      widthCm: 60,
      since: '2026-11-01',
      lastDate: '2026-11-01',
      endedAt: undefined,
      recordId: 'onion',
    }),
    // Less than a tenth of the ground: not told.
    seen('basil', 'mints', { widthCm: 5, recordId: 'basil' }),
  ];
  const { story } = suggest(input({ ...options, history }));
  // The onion is in the ground, so it is under no year.
  assert.deepEqual(
    story.before.map(({ year, crops }) => [year, crops.map(({ crop, greenManure }) => [crop.id, greenManure])]),
    [
      [
        '2025',
        [
          ['tomato', false],
          ['vetch', true],
        ],
      ],
    ],
  );
  // Three years after the tomato was first seen gone; the onion, with no wait, only straight after.
  assert.deepEqual(
    story.avoid.map(({ family, untilYear }) => [family.familyId, untilYear]),
    [
      ['nightshades', '2028'],
      ['lilies', undefined],
    ],
  );
  assert.equal(story.unknownPercent, 0);
});

test('ideas are crops, without their cultivars, in groups: those grown before first and new ones to try', () => {
  const ids = ['old', 'fresh', 'other', 'third', 'fourth', 'plain'];
  const families = { old: 'a', fresh: 'b', other: 'c', third: 'd', fourth: 'e', plain: 'b' };
  const catalogue = {
    families: Object.values(families).map((id) => ({ ...crop(id), id })),
    crops: ids.map((id) => crop(id, families[id])),
    cultivars: [{ ...crop('early'), cropId: 'plain', borderDistanceCm: null, livingMulchEnabled: null }],
    rules: [],
  };
  const data = references({
    plant_calendar_entries: ids.map((id) => entry({ id, crop_id: id })),
    calendar_windows: ids.map((id) => window({ id, calendar_entry_id: id })),
  });
  const history = [seen('old', 'a', { lastDate: '2025-05-01' })];
  const { groups } = suggest(input({ catalogue, references: data, history }));
  const offered = (ideas) => ideas.map((idea) => idea.id);
  assert.deepEqual(offered(groups.recommended), []);
  // Three never grown, each of another family.
  assert.deepEqual(offered(groups.toTry), ['fourth', 'fresh', 'other']);
  // The crop grown before comes first, though its family is now a caution for another row.
  assert.deepEqual(offered(groups.avoid), ['old']);
  // The cultivar of `plain` is not offered beside it: it is chosen in the area's fields.
  assert.deepEqual(offered(groups.fine), ['plain', 'third']);
});
