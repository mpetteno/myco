/*
 * The advice on mulching in the bed editor: whether the crop of an area is mulched, on the line
 * that opens the area's layers and before the layers laid on several areas. The bed's advice is
 * about what to plant, and says nothing of it. See docs/activities.md, "Advice on mulching".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { mulchRule } from '../../support/fixtures/care.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { act, canvasProps, click, emulatePhone, openBed, suggestionsPanel } from '../../support/ui/layout-editor.mjs';

const rule = (id, values = {}) => mulchRule({ id, crop_id: snapshot.id, name: id, ...values });

// A second crop, which is better without mulch, in the other half of the bed.
const other = { ...snapshot, id: 'type-b', name: 'Type B' };

const rules = [
  rule('straw', { start_days: 14, start_month: 6, end_month: 8, notes: 'Lay it on warm soil.' }),
  rule('film', { mulch_advice: 'optional', mulch_form: 'sheet', source_url: 'https://example.org/film' }),
  rule('bare', { crop_id: other.id, mulch_advice: 'avoid', mulch_form: null }),
  // Care to do is no advice on mulch.
  rule('hoe', { kind: 'plant_work', mulch_advice: null, mulch_form: null, start_days: 10 }),
];

const half = (id, values = {}) => rows({ id, widthCm: 50, ...values });

const twoCrops = { ...bed, areaPlan: areaPlan(half('area-a'), half('area-b', { xCm: 50, crop: other })) };

const crop = (id, name) => ({
  id,
  name,
  familyId: 'family-a',
  notes: '',
  version: 1,
  plantSpacingCm: 30,
  rowSpacingCm: 40,
  borderDistanceCm: 15,
});

const options = () => ({
  location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
  catalogue: {
    families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
    crops: [crop('type-a', 'Type A'), crop('type-b', 'Type B')],
    rules: [],
  },
  references: {
    plant_guidance: [],
    plant_depths: [],
    rotation_rules: [],
    care_rules: rules,
    mulch_categories: [],
    calendar_profiles: [],
    calendar_coverage: [],
    plant_calendar_entries: [],
    calendar_windows: [],
  },
});

// The line that opens the layers of the selected area: its title, then each line of advice under it.
// `label` is the name of the layers in the page's language.
const layersLine = (label = 'Area mulch') => {
  const [title, advice] = document.querySelectorAll(`details[aria-label="${label}"] > summary > span > span`);
  return [title.textContent, ...[...(advice?.querySelectorAll('span') ?? [])].map((line) => line.textContent)];
};

test('the line that opens the layers of an area says whether its crop is mulched', async () => {
  await openBed(twoCrops, options());
  // The area has one crop, so its lines do not name it.
  assert.deepEqual(layersLine(), [
    'Mulch · 0 layers',
    'Advised · Loose material · 14 days after planting · Jun–Aug',
    'Optional · Sheet · Before the planting',
  ]);
  await act(async () => canvasProps().selection.onSelect('area-b'));
  assert.deepEqual(layersLine(), ['Mulch · 0 layers', 'Better without']);
});

// One area of alternating rows: a cultivar of the crop that is mulched, and the crop that is better without.
const twoCropsInOneArea = () => {
  const mixed = patternArea('alternating', { lengthCm: 100, rowCount: 2 });
  mixed.pattern.components[0].crop = { ...snapshot, cultivarId: 'early', cultivarName: 'Early' };
  mixed.pattern.components[1].crop = other;
  return { ...bed, areaPlan: patternPlan(mixed) };
};

test('the crops of one area that are advised differently are named, without their cultivars', async () => {
  await openBed(twoCropsInOneArea(), options());
  assert.deepEqual(layersLine(), [
    'Mulch · 0 layers',
    'Type A: Advised · Loose material · 14 days after planting · Jun–Aug',
    'Type A: Optional · Sheet · Before the planting',
    'Type B: Better without',
  ]);
});

test('in Italian, the line of the layers says in Italian how many layers, how many days after planting and in which months', async () => {
  await openBed(twoCropsInOneArea(), { ...options(), locale: 'it' });
  assert.deepEqual(layersLine('Pacciamatura dell’area'), [
    'Pacciamatura · 0 strati',
    'Type A: Consigliata · Materiale sfuso · 14 giorni dopo l’impianto · giu–ago',
    'Type A: Facoltativa · Telo · Prima dell’impianto',
    'Type B: Meglio senza',
  ]);
});

test('on a phone, the page of an area says on the line of its layers whether its crop is mulched', async (t) => {
  t.after(emulatePhone());
  await openBed(twoCrops, options());
  assert.equal(document.querySelector('details[aria-label="Area mulch"]'), null, 'the drawing is in view');
  await click('Edit area');
  assert.ok(document.querySelector('dialog[open] details[aria-label="Area mulch"]'));
  assert.deepEqual(layersLine(), [
    'Mulch · 0 layers',
    'Advised · Loose material · 14 days after planting · Jun–Aug',
    'Optional · Sheet · Before the planting',
  ]);
});

test('the layers laid on several areas are said the advice of the crops of the chosen areas', async () => {
  await openBed(twoCrops, { ...options(), selectArea: false });
  await click('Mulch several areas');
  // The paragraphs of the panel that say whether a crop is mulched.
  const advice = () =>
    [...document.querySelectorAll('#bed-inspector p')]
      .map((line) => line.textContent)
      .filter((text) => /Advised|Optional|Better without/.test(text));
  assert.deepEqual(advice(), []);
  await act(async () => document.querySelectorAll('fieldset input[type="checkbox"]')[2].click());
  assert.deepEqual(advice(), ['Type B: Better without']);
});

test("the bed's advice says nothing of mulching the crops that are there", async () => {
  await openBed(twoCrops, { ...options(), selectArea: false });
  await click('Advice');
  assert.ok(suggestionsPanel());
  assert.doesNotMatch(suggestionsPanel().textContent, /Mulch advice|Lay it on warm soil/);
});
