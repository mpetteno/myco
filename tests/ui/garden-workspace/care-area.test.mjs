/*
 * The care of an area: the selected area of Actual state, and each area of a bed on a phone, say
 * the care to do for the crops that stand there, whenever it comes, and how to look after them,
 * or how to look after the green manure sown there. See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, broadcast, mixture, rows } from '../../support/fixtures/areas.mjs';
import { careRule } from '../../support/fixtures/care.mjs';
import { readableDay } from '../../support/readable-day.mjs';
import { activity, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  adviceCatalogue,
  adviceReferences,
  button,
  calendar,
  canvasProps,
  click,
  closeCalendar,
  emulatePhone,
  f,
  garden,
  open,
  record,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

// The garden as last recorded: a bed with two areas planted with rows of Type A.
const near = rows({ id: 'near', widthCm: 50, lengthCm: 100 });
const far = rows({ id: 'far', xCm: 50, widthCm: 50, lengthCm: 100 });
const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: areaPlan(near, far) }] };

const rule = (values = {}) =>
  careRule({
    id: 'hoe',
    crop_id: 'type-a',
    name: 'Hoe the rows',
    repeat_days: 14,
    start_month: 1,
    end_month: 12,
    ...values,
  });

// Advice: care with no days and no season.
const water = rule({
  id: 'water',
  name: 'Water at the foot',
  notes: 'Keep the leaves dry.',
  condition_notes: 'In the morning.',
  repeat_days: null,
  start_month: null,
  end_month: null,
});

// The far area was hoed two days ago: its care comes again in twelve days.
const hoed = {
  ...activity('hoed', garden.id, 'Hoe the rows'),
  status: 'completed',
  plannedDate: '2026-12-18',
  completedDate: '2026-12-18',
  care: { ruleId: 'hoe', cropIds: ['type-a'], areaIds: ['far'] },
};

async function openGarden(t, values = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({
    records: [record('before', '2026-12-01', planted), record('latest', '2026-12-05', planted)],
    catalogue: adviceCatalogue(),
    references: { ...adviceReferences(), care_rules: [rule(), water] },
    careMarkRequests: [],
    activities: [hoed],
    ...values,
  });
  await settle();
}

// Picks an area of the bed, inspecting the bed first while the garden is still shown.
async function inspectArea(id) {
  if (button('Select fixture bed')) {
    await click('Select fixture bed');
    await click('Inspect bed');
  }
  await act(async () => canvasProps().selection.onSelect(id));
  await settle();
}

const section = (title, within = document.body) =>
  [...within.querySelectorAll('section')].find(
    (item) => !item.closest('[hidden]') && item.querySelector('h3')?.textContent === title,
  );

// Each care to do: its place and when it is due.
const careRows = (within, title = 'Care to do') =>
  [...(section(title, within)?.querySelectorAll('article') ?? [])].map((row) =>
    [...row.querySelectorAll('li'), careState(row)].map((line) => line.textContent),
  );

// Where a care stands, to do or due on a day: what its row is described by, after its name.
const careState = (row) => document.getElementById(row.getAttribute('aria-describedby'));

// The folded indications under an area, by the title of their line.
const indications = (title, within = document.body) =>
  [...within.querySelectorAll('details')].find(
    (item) => !item.closest('[hidden]') && item.querySelector(':scope > summary')?.textContent.startsWith(title),
  );

const adviceLines = (within) =>
  [...(indications('Care guidance', within)?.querySelectorAll('li') ?? [])].map((item) =>
    [...item.querySelectorAll('p, strong')].map((line) => line.textContent),
  );

test('the selected area of Actual state says the care to do there and its advice', async (t) => {
  await openGarden(t);
  await inspectArea('near');
  assert.deepEqual(careRows(), [['Herbs · area 1', 'To do']]);
  assert.deepEqual(adviceLines(), [
    ['Work on the plant', 'Water at the foot', 'Type A', 'Keep the leaves dry.', 'In the morning.'],
  ]);
});

test('an area says its care whenever it comes, before today’s work lists it', async (t) => {
  await openGarden(t);
  // The care of the far area comes in twelve days.
  await inspectArea('far');
  assert.deepEqual(careRows(), [['Herbs · area 2', 'Next: Jan 1, 2027']]);
  assert.equal(adviceLines().length, 1);
});

test('care recorded as done from an area is of that area alone', async (t) => {
  await openGarden(t);
  await inspectArea('near');
  await click('Record Hoe the rows as done');
  await settle();
  await submit();
  await settle();
  assert.deepEqual(f().addWrites[0].details.care, { ruleId: 'hoe', cropIds: ['type-a'], areaIds: ['near'] });
  assert.deepEqual(careRows(), [['Herbs · area 1', 'Next: Jan 3, 2027']]);
});

test('an area whose crops ask for no care says nothing of it', async (t) => {
  await openGarden(t, { references: adviceReferences() });
  await inspectArea('near');
  assert.equal(section('Care to do'), undefined);
  assert.equal(indications('Care guidance'), undefined);
});

test('the indications of an area say what its crop asks for and when it is usually harvested', async (t) => {
  const references = adviceReferences();
  references.plant_calendar_entries.push({ ...references.plant_calendar_entries[0], id: 'pick', activity: 'harvest' });
  references.calendar_windows.push({ id: 'picking', calendar_entry_id: 'pick', start_month: 6, end_month: 9 });
  references.plant_guidance = [
    { id: 'guide', crop_id: 'type-a', sun_requirement: 'full_sun', rotation_years: 3, watering_notes: 'At the foot.' },
  ];
  const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
  const located = { ...planted, location };
  await openGarden(t, {
    garden: located,
    records: [record('latest', '2026-12-05', located)],
    references,
    activities: [],
  });
  await inspectArea('near');
  const said = indications('Care guidance');
  assert.equal(said.open, false);
  assert.match(said.textContent, /SunlightFull sun/);
  assert.match(said.textContent, /At the foot\./);
  assert.match(said.textContent, /Usually harvested: Jun–Sept?/);
  // What planting it takes is read before planting, in Advice.
  assert.doesNotMatch(said.textContent, /Rotation interval/);
});

test('an area of green manure is said by its mixture, with indications for the whole of it', async (t) => {
  const sown = (notes) => ({
    ...garden,
    beds: [
      {
        ...garden.beds[0],
        areaPlan: areaPlan(
          broadcast({ id: 'near', widthCm: 50, lengthCm: 100, sowing: { kind: 'mixture', mixture: mixture() } }),
        ),
      },
    ],
    name: notes,
  });
  await openGarden(t, {
    records: [record('latest', '2026-12-05', sown('plain'))],
    references: { ...adviceReferences(), care_rules: [rule(), water] },
    seedMixtures: [
      { id: mixture().id, name: 'Autumn mix', notes: 'Sow before the frost.', version: 2, components: [] },
    ],
    activities: [],
  });
  await inspectArea('near');
  const said = indications('Green manure care');
  // As the catalogue has the mixture now, and nothing of the care of its crops.
  assert.match(said.textContent, /Autumn mix/);
  assert.match(said.textContent, /Sow before the frost\./);
  assert.equal(indications('Care guidance'), undefined);
  assert.equal(section('Care to do'), undefined);
});

test('the summary of a bed says how to look after all it has, each crop and each green manure once', async (t) => {
  const references = adviceReferences();
  references.plant_guidance = [{ id: 'guide', crop_id: 'type-a', sun_requirement: 'full_sun' }];
  const sown = broadcast({
    id: 'manure',
    yCm: 100,
    widthCm: 100,
    lengthCm: 50,
    sowing: { kind: 'mixture', mixture: mixture() },
  });
  const bed = { ...garden.beds[0], lengthCm: 150, areaPlan: areaPlan(near, far, sown) };
  const whole = { ...garden, beds: [bed] };
  await openGarden(t, { records: [record('latest', '2026-12-05', whole)], references, activities: [] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await settle();
  // Two areas of the same crop are said once, without a line to open for each crop.
  const said = indications('Care guidance');
  assert.match(said.textContent, /SunlightFull sun/);
  assert.equal(said.querySelectorAll('details').length, 0);
  assert.match(indications('Green manure care').textContent, /Green manure mix/);
});

test('an earlier garden says nothing of the care of its areas', async (t) => {
  await openGarden(t);
  await calendar();
  await settle();
  const day = visible(`aside button[aria-label^="${readableDay('2026-12-02')},"]`)[0];
  await act(async () => day.click());
  await settle();
  await closeCalendar();
  await inspectArea('near');
  assert.match(document.body.textContent, /Saved row spacing/);
  assert.equal(section('Care to do'), undefined);
  assert.equal(indications('Care guidance'), undefined);
});

test('on a phone, each area of a bed says its care', async (t) => {
  t.after(emulatePhone());
  await openGarden(t);
  await click('Herbs');
  await settle();
  const areas = visible('section[aria-label="Areas"]')[0];
  // The areas themselves, without the indications folded inside each.
  const [first, second] = [...areas.querySelectorAll('details')].filter(
    (item) => !item.parentElement.closest('details'),
  );
  await act(async () => first.querySelector('summary').click());
  assert.deepEqual(careRows(first), [['Herbs · area 1', 'To do']]);
  assert.equal(adviceLines(first).length, 1);
  await act(async () => second.querySelector('summary').click());
  assert.deepEqual(careRows(second), [['Herbs · area 2', 'Next: Jan 1, 2027']]);
});

test('in Italian, the selected area says its care with the number of the area and the day it comes', async (t) => {
  await openGarden(t, { locale: 'it' });
  await click('Select fixture bed');
  await click('Esamina proda');
  await act(async () => canvasProps().selection.onSelect('far'));
  await settle();
  assert.deepEqual(careRows(document.body, 'Cure da fare'), [['Herbs · area 2', 'Prossima: 1 gen 2027']]);
});
