/*
 * The advice on the mulch a plan lays: the rules of the crop of its area, the day proposed once
 * the planting has one, and the yellow lines for a day or layers that go against the advice,
 * which stop nothing. See docs/activities.md, "Advice on mulching".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mulchRule } from '../../support/fixtures/care.mjs';
import { settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  activityRow,
  button,
  choosePlanDate,
  click,
  currentForm,
  editDraft,
  emulatePhone,
  f,
  open,
  rowButton,
  transplantReadinessFixture,
} from '../../support/ui/workspace.mjs';

const rule = (fixture, id, values = {}) => mulchRule({ id, crop_id: fixture.crop.id, name: id, ...values });

const material = (name, estimateMode) => ({ id: name, name, notes: '', version: 1, estimateMode });

// A draft with one area to sow in place and to mulch, with straw unless another material is given.
function toMulch(rules, layer = material('Straw', 'bulk')) {
  const fixture = transplantReadinessFixture();
  const { bed, area } = fixture;
  const mulch = [{ id: 'layer', material: layer, depthCm: 5 }];
  const document = fixture.drafts[0].document;
  document.seedbed = { links: [], manual: [] };
  document.beds[0].areaPlan.areas[0].mulch = mulch;
  fixture.references.care_rules = rules(fixture);
  fixture.activityProposals.push({
    type: 'mulch',
    bedId: bed.id,
    areaId: area.id,
    changes: [{ facet: 'mulch', bed: bed.id, area: area.id, before: [], after: mulch }],
  });
  return fixture;
}

// Straw thirty days after a sowing, with what the source says.
const straw = (fixture) => [
  rule(fixture, 'straw', {
    start_days: 14,
    sowing_start_days: 30,
    notes: 'Lay it once the soil is warm.',
    source_url: 'https://example.org/mulch',
  }),
  // The care to do of the crop is no part of the advice.
  rule(fixture, 'hoe', { kind: 'plant_work', mulch_advice: null, mulch_form: null, start_days: 10 }),
];

async function openPlanner(t, fixture) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await settle();
}

const mulchRow = () => activityRow('Mulch');

const sowing = () => activityRow('Direct sowing');

const advice = () => mulchRow().querySelector('section[aria-label="Mulch advice"]');

// The lines of the crops; a range of days is written with thin spaces.
const lines = (section = advice()) =>
  [...section.querySelector('ul').querySelectorAll('p')].map((line) => line.textContent.replace(/\s/g, ' '));

const warnings = () =>
  [...(advice().querySelector('ul[aria-label="Caution"]')?.children ?? [])].map((line) => line.textContent);

const dateOf = (row) => /Selected date · (\w+ \d+, \d+)/.exec(row.textContent)?.[1];

test('a mulch says what its crop is advised, with the note and the source of the advice', async (t) => {
  await openPlanner(t, toMulch(straw));
  assert.equal(sowing().querySelector('section[aria-label="Mulch advice"]'), null);
  assert.deepEqual(lines(), [
    'Type A',
    'Advised · Loose material · 14 days after a transplant, 30 days after a direct sowing',
    'Lay it once the soil is warm.',
    'Without a planting day there is no advised day.',
  ]);
  assert.equal(advice().querySelector('a').href, 'https://example.org/mulch');
});

test('a mulch is proposed no day while its planting has none', async (t) => {
  await openPlanner(t, toMulch(straw));
  assert.equal(rowButton(mulchRow(), 'Use suggested date'), undefined);
  assert.deepEqual(warnings(), []);
});

test('a mulch is proposed a day once the planting has one', async (t) => {
  await openPlanner(t, toMulch(straw));
  await choosePlanDate(sowing(), '2026-04-04');
  assert.equal(lines().at(-1), 'First advised day: May 4, 2026 · Counted from the planting: Apr 4, 2026');
  assert.equal(rowButton(mulchRow(), 'Use suggested date').textContent, 'Use suggested date · May 4, 2026');
  assert.deepEqual(warnings(), []);
});

test('a mulch laid before its advised day says so in yellow, which stops nothing', async (t) => {
  await openPlanner(t, toMulch(straw));
  await choosePlanDate(sowing(), '2026-04-04');
  // Laid with the sowing, it is early: said in yellow, in place of the line of the other activities.
  await choosePlanDate(mulchRow(), '2026-04-04');
  assert.deepEqual(warnings(), ['Early for Type A. First advised day: May 4, 2026.']);
  assert.doesNotMatch(mulchRow().textContent, /outside the current recommendation/);
  assert.equal(rowButton(mulchRow(), 'Schedule').disabled, false);
});

test('Use suggested date takes a mulch laid early to its first advised day', async (t) => {
  await openPlanner(t, toMulch(straw));
  await choosePlanDate(sowing(), '2026-04-04');
  await choosePlanDate(mulchRow(), '2026-04-04');
  await act(async () => rowButton(mulchRow(), 'Use suggested date').click());
  assert.equal(dateOf(mulchRow()), 'May 4, 2026');
  assert.deepEqual(warnings(), []);
});

// Three strips across the bed to mulch with the same straw: two of the crop, and one of another crop between them.
function threeStrips() {
  const fixture = toMulch(straw);
  const { bed } = fixture;
  const [first] = fixture.drafts[0].document.beds[0].areaPlan.areas;
  const strip = (index) => ({ ...first, id: `strip-${index}`, xCm: index * 30, widthCm: 30, rowCount: 1 });
  const other = { ...first.pattern, crop: { ...fixture.crop, id: 'type-b', name: 'Type B' } };
  const strips = [strip(0), { ...strip(1), pattern: other }, strip(2)];
  fixture.drafts[0].document.beds[0].areaPlan.areas = strips;
  fixture.activityProposals.length = 0;
  fixture.activityProposals.push(
    ...strips.map(({ id, mulch }) => ({
      type: 'mulch',
      bedId: bed.id,
      areaId: id,
      changes: [{ facet: 'mulch', bed: bed.id, area: id, before: [], after: mulch }],
    })),
  );
  return fixture;
}

test('a mulch of several areas names the areas of a crop by their numbers, in words', async (t) => {
  await openPlanner(t, threeStrips());
  assert.equal(lines()[0], 'Type A · areas 1 and 3');
});

test('Use suggested dates gives a mulch its day after the planting has its own', async (t) => {
  await openPlanner(t, toMulch(straw));
  await click('Use suggested dates');
  const sown = new Date(dateOf(sowing()));
  const mulched = new Date(dateOf(mulchRow()));
  assert.equal((mulched - sown) / 86_400_000, 30);
  assert.deepEqual(warnings(), []);
});

// A sheet is the advice, and optional: the straw of the draft is not what the crop is advised.
const film = (fixture) => [rule(fixture, 'film', { mulch_form: 'sheet', mulch_advice: 'optional' })];

test('a mulch is warned of when its layers are not those advised', async (t) => {
  await openPlanner(t, toMulch(film));
  await choosePlanDate(sowing(), '2026-04-04');
  assert.deepEqual(lines(), ['Type A', 'Optional · Sheet · Before the planting']);
  assert.deepEqual(warnings(), ['For Type A the advice is a sheet, laid before the planting.']);
  assert.equal(rowButton(mulchRow(), 'Use suggested date'), undefined);
});

test('a mulch whose layers are not those advised still goes on the calendar, where it says so', async (t) => {
  await openPlanner(t, toMulch(film));
  await choosePlanDate(sowing(), '2026-04-04');
  await choosePlanDate(mulchRow(), '2026-04-10');
  await act(async () => rowButton(mulchRow(), 'Schedule').click());
  await settle();
  assert.equal(f().planWrites.length, 1);
  // On the calendar it still says so.
  const scheduled = button('Move back to draft').closest('div[id]');
  assert.match(scheduled.querySelector('h3').textContent, /^Mulch/);
  assert.match(scheduled.textContent, /For Type A the advice is a sheet, laid before the planting\./);
});

test('a crop that is better without mulch says so', async (t) => {
  const bare = (fixture) => [rule(fixture, 'bare', { mulch_advice: 'avoid', mulch_form: null })];
  await openPlanner(t, toMulch(bare));
  assert.deepEqual(lines(), ['Type A', 'Better without']);
  assert.deepEqual(warnings(), ['Type A: better without mulch.']);
});

// A sheet is the advice, and the draft lays one.
const sheet = (fixture) => [rule(fixture, 'film', { mulch_form: 'sheet' })];

test('a sheet is advised for the week before the planting', async (t) => {
  await openPlanner(t, toMulch(sheet, material('Fabric', 'sheet')));
  await choosePlanDate(sowing(), '2026-04-04');
  assert.equal(lines().at(-1), 'Advised days: Mar 28 – Apr 4, 2026 · Counted from the planting: Apr 4, 2026');
});

test('a sheet laid after the planting says it is late', async (t) => {
  await openPlanner(t, toMulch(sheet, material('Fabric', 'sheet')));
  await choosePlanDate(sowing(), '2026-04-04');
  await choosePlanDate(mulchRow(), '2026-04-10');
  assert.deepEqual(warnings(), ['Late for Type A. Last advised day: Apr 4, 2026.']);
});

test('on a phone a mulch lists its cautions under the advice of its crop', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(toMulch(film));
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await settle();
  await choosePlanDate(sowing(), '2026-04-04');
  assert.deepEqual(lines(), ['Type A', 'Optional · Sheet · Before the planting']);
  assert.deepEqual(warnings(), ['For Type A the advice is a sheet, laid before the planting.']);
});

test('in Italian a mulch says the areas of a crop and the days it is advised, in words', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...threeStrips(), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  await settle();
  const said = lines(currentForm().querySelector('section[aria-label="Consigli di pacciamatura"]'));
  assert.deepEqual(said.slice(0, 2), [
    'Type A · aree 1 e 3',
    'Consigliata · Materiale sfuso · 14 giorni dopo un trapianto, 30 giorni dopo una semina diretta',
  ]);
});
