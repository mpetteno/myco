/*
 * The mulch the catalogue advises, among the care to do: a crop that stands in an area without
 * mulch is recalled, to be skipped or no longer followed, never planned or recorded from there,
 * and an area that has a layer is not. See docs/activities.md, "Advice on mulching".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { mulchRule } from '../../support/fixtures/care.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { settle } from '../../support/ui/work-calendar.mjs';
import {
  adviceCatalogue,
  adviceReferences,
  button,
  click,
  emulatePhone,
  f,
  garden,
  open,
  record,
  visible,
} from '../../support/ui/workspace.mjs';

// The garden as last recorded: its bed planted with rows of Type A, with the layers given.
const planted = (...mulch) => ({
  ...garden,
  beds: [{ ...garden.beds[0], areaPlan: areaPlan(rows({ lengthCm: 100, mulch })) }],
});

const rule = (values = {}) =>
  mulchRule({
    id: 'straw',
    crop_id: 'type-a',
    name: 'Straw around the plants',
    notes: 'Lay it on weeded, moist soil.',
    start_days: 14,
    start_month: 6,
    end_month: 8,
    ...values,
  });

// On 20 June, a garden whose crop is advised straw from June to August, with its care to do listed: in
// today’s work, which `way` leads to on a computer in English.
async function openGarden(t, { mulch = [], rules = [rule()], locale, way = ['Menu', 'Today’s work'] } = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-20T12:00:00Z') });
  await open({
    records: [record('existing', '2026-01-01', planted(...mulch))],
    catalogue: adviceCatalogue(),
    references: { ...adviceReferences(), care_rules: rules },
    careMarkRequests: [],
    locale,
  });
  await settle();
  for (const label of way) await click(label);
  await settle();
}

// The care to do, under its title: in today’s work, or on the page of a phone.
const careSection = (title = 'Care to do') =>
  visible('section').find((section) => section.querySelector('h2, h3')?.textContent === title);

// Each row of the list: the lines of its text.
const careRows = (title) =>
  [...(careSection(title)?.querySelectorAll('article') ?? [])].map((row) =>
    [...row.querySelectorAll('p, strong, li')].map((line) => line.textContent),
  );

test('a crop that stands without the mulch it is advised is recalled, to skip or no longer follow', async (t) => {
  await openGarden(t);
  assert.deepEqual(careRows(), [
    [
      'Mulch',
      'Straw around the plants',
      'Type A',
      'Herbs · area 1',
      'Advised · Loose material · 14 days after planting · Jun–Aug',
      'To do',
      'Lay it on weeded, moist soil.',
      'A mulch is laid in a draft: add the layer to the area there and plan it.',
    ],
  ]);
  assert.deepEqual(
    [...careSection().querySelectorAll('article button')].map((item) => item.textContent),
    ['Skip', 'Do not follow'],
  );
  assert.equal(button('Done Straw around the plants'), undefined);

  await click('Skip Straw around the plants');
  await settle();
  const [{ marks }] = f().careMarkRequests;
  assert.deepEqual(
    marks.map(({ kind, ruleId, cropId, day }) => [kind, ruleId, cropId, day]),
    [['skipped', 'straw', 'type-a', '2026-06-20']],
  );
  // Skipped once, it is not asked again this season.
  assert.equal(careSection(), undefined);
});

test('an area that has a layer of mulch is not recalled', async (t) => {
  await openGarden(t, { mulch: [{ id: 'layer', material: straw }] });
  assert.equal(careSection(), undefined);
});

test('an optional mulch, a sheet and a crop better without are not recalled', async (t) => {
  const rules = [
    rule({ id: 'optional', mulch_advice: 'optional' }),
    rule({ id: 'film', mulch_form: 'sheet', start_days: null }),
    rule({ id: 'bare', mulch_advice: 'avoid', mulch_form: null, start_days: null, start_month: null, end_month: null }),
  ];
  await openGarden(t, { rules });
  assert.equal(careSection(), undefined);
});

test('on a phone, the Activities tab recalls the mulch a crop is advised, to skip there', async (t) => {
  t.after(emulatePhone());
  await openGarden(t, { way: ['Activities'] });
  assert.deepEqual(careRows()[0].slice(0, 4), ['Mulch', 'Straw around the plants', 'Type A', 'Herbs · area 1']);
  assert.equal(button('Record Straw around the plants as done'), undefined);
  await click('Skip Straw around the plants');
  await settle();
  assert.equal(f().careMarks.length, 1);
  assert.equal(careSection(), undefined);
});

test('in Italian, the mulch advised says its form, its days and its months in Italian', async (t) => {
  await openGarden(t, { locale: 'it', way: ['Menu', 'Lavori di oggi'] });
  assert.deepEqual(careRows('Cure da fare')[0].slice(3, 6), [
    'Herbs · area 1',
    'Consigliata · Materiale sfuso · 14 giorni dopo l’impianto · giu–ago',
    'Da fare',
  ]);
});
