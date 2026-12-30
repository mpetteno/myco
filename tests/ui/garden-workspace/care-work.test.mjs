/*
 * The dialog of a row of «Care to do»: it records the care as done, plans it for a day, or
 * records as done the care its activities already plan. One care activity is saved for each bed;
 * a top dressing takes a material, with the amount a product's own dose comes to.
 * See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { careRule } from '../../support/fixtures/care.mjs';
import { queries, shownAsPage } from '../../support/ui/dom.mjs';
import { activity, settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  adviceCatalogue,
  adviceReferences,
  button,
  change,
  click,
  currentForm,
  emulatePhone,
  escape,
  f,
  field,
  garden,
  open,
  openDialogs,
  record,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

// The garden as last recorded: its bed of one square metre planted with rows of Type A.
const herbs = { ...garden.beds[0], areaPlan: areaPlan(rows({ lengthCm: 100 })) };
const planted = { ...garden, beds: [herbs] };

// The same garden with a second bed of two square metres, planted with the same crop.
const roots = {
  id: 'bed-b',
  name: 'Roots',
  xCm: 200,
  yCm: 0,
  widthCm: 100,
  lengthCm: 200,
  areaPlan: areaPlan(rows({ id: 'area-b' })),
};

const twoBeds = { ...garden, beds: [herbs, roots] };

const rule = (values = {}) =>
  careRule({
    id: 'hoe',
    crop_id: 'type-a',
    name: 'Hoe the rows',
    notes: 'Break the crust between the rows.',
    repeat_days: 14,
    start_month: 1,
    end_month: 12,
    ...values,
  });

// A top dressing that names the fertilizers, and a catalogue with one of them and its dose.
const feed = rule({ id: 'feed', kind: 'feeding', name: 'Feed the plants', product_category_id: 'fertilizers' });

const productCatalogue = {
  categories: [{ id: 'fertilizers', name: 'Fertilizers', version: 1, preparation_kind: 'fertilizer' }],
  products: [
    {
      id: 'tomato-feed',
      name: 'Tomato feed',
      category_id: 'fertilizers',
      rate_amount: 80,
      rate_unit: 'g',
      archived: false,
      version: 1,
    },
  ],
  rates: [],
};

// On 20 December, a garden whose crop follows one care all year round, never done yet.
async function openGarden(t, { layout = planted, rules = [rule()], ...values } = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({
    records: [record('existing', '2026-01-01', layout)],
    catalogue: adviceCatalogue(),
    references: { ...adviceReferences(), care_rules: rules },
    careMarkRequests: [],
    ...values,
  });
  await settle();
}

const panel = () =>
  visible('dialog[open]').find((dialog) => dialog.querySelector('h2')?.textContent === 'Today’s work');

async function openPanel() {
  await click('Menu');
  await click('Today’s work');
  await settle();
}

const careSection = (within = panel()) =>
  [...within.querySelectorAll('section')].find((section) => section.textContent.startsWith('Care to do'));

// Each row of the list: the lines of its text.
const careRows = (within) =>
  [...(careSection(within)?.querySelectorAll('article') ?? [])].map((row) =>
    [...row.querySelectorAll('p, strong, li')].map((line) => line.textContent),
  );

async function press(label) {
  await click(label);
  await settle();
}

async function send() {
  await submit();
  await settle();
}

// The tick of an area among those of a bed, in the care dialog.
const areaBox = (bed, label = 'Area 1') =>
  [
    ...[...currentForm().querySelectorAll('fieldset')]
      .find((group) => group.querySelector('legend')?.textContent === bed)
      .querySelectorAll('label'),
  ]
    .find((item) => item.textContent.startsWith(label))
    .querySelector('input');

// The field with this label, which a screen reader says and the form does not write; null when there is none.
const labelled = (label) =>
  [...currentForm().querySelectorAll('label')].find((item) => item.textContent.trim() === label)?.control ?? null;

async function tick(box) {
  await act(async () => box.click());
}

const alertText = () => currentForm().querySelector('[role="alert"]')?.textContent;

// What a field says is wrong with it: the notes it is described by, once it is marked wrong.
const fieldError = (label) =>
  field(label).getAttribute('aria-invalid') === 'true'
    ? field(label)
        .getAttribute('aria-describedby')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' ')
    : undefined;

// A planned care activity of the bed Herbs, as the dialog adds it.
const plannedCare = (id, day, values = {}) => ({
  ...activity(id, garden.id, 'Hoe the rows'),
  bedId: 'bed-a',
  bedName: 'Herbs',
  plannedDate: day,
  workRecap: 'Break the crust between the rows.',
  workItems: [],
  draftActivity: true,
  recordsLayout: false,
  activityChanges: [],
  care: { ruleId: 'hoe', cropIds: ['type-a'], areaIds: ['area-a'] },
  ...values,
});

test('Done records the care of a row as a care activity of its bed, done today', async (t) => {
  await openGarden(t);
  await openPanel();
  await press('Record Hoe the rows as done');
  assert.deepEqual(openDialogs().at(-1), 'Record care as done');
  const form = currentForm();
  assert.match(form.textContent, /Hoe the rowsType ABreak the crust between the rows\./);
  assert.equal(field('Date').value, '2026-12-20');
  assert.equal(field('Date').max, '2026-12-20');
  assert.equal(areaBox('Herbs').checked, true);
  // Care that is no top dressing spreads nothing.
  assert.equal(field('Material'), undefined);
  await change(field('Notes'), 'Dry ground');
  await send();

  assert.deepEqual(openDialogs(), ['Today’s work']);
  const [{ request, ...write }] = f().addWrites;
  assert.deepEqual(write, {
    details: {
      gardenId: garden.id,
      bedId: 'bed-a',
      activityType: 'care',
      plannedDate: '2026-12-20',
      title: 'Hoe the rows',
      notes: 'Dry ground',
      workRecap: 'Break the crust between the rows.',
      workItems: [],
      care: { ruleId: 'hoe', cropIds: ['type-a'], areaIds: ['area-a'] },
    },
    done: true,
    photoPaths: undefined,
  });
  assert.equal(f().activities[0].id, request);
  assert.equal(f().activities[0].status, 'completed');
  // Done today, it comes again in two weeks: past the days the list looks ahead.
  assert.equal(careSection(), undefined);
});

// The dialog that records the one care of the garden as done, opened from today’s work.
async function openRecord(t, values) {
  await openGarden(t, values);
  await openPanel();
  await press('Record Hoe the rows as done');
}

test('a day in the future is refused for care that is done', async (t) => {
  await openRecord(t);
  await change(field('Date'), '2026-12-21');
  await send();
  // What one field explains is said under it, and the field takes the focus.
  assert.equal(fieldError('Date'), 'Choose today or an earlier date: only work already done can be recorded.');
  assert.equal(document.activeElement, field('Date'));
  assert.equal(alertText(), undefined);
});

test('a row with no area ticked is refused until one is ticked', async (t) => {
  await openRecord(t);
  await change(field('Date'), '2026-12-18');
  await tick(areaBox('Herbs'));
  await send();
  assert.equal(fieldError('Date'), undefined);
  assert.equal(alertText(), 'Tick at least one area.');
  assert.deepEqual(f().addWrites ?? [], []);
  await tick(areaBox('Herbs'));
  await send();
  assert.equal(f().addWrites[0].details.plannedDate, '2026-12-18');
  assert.equal(f().activities[0].completedDate, '2026-12-18');
});

test('Schedule opens on today, with no word of a next time', async (t) => {
  await openGarden(t);
  await openPanel();
  await press('Schedule Hoe the rows');
  assert.deepEqual(openDialogs().at(-1), 'Schedule care');
  assert.equal(field('Date').value, '2026-12-20');
  assert.doesNotMatch(currentForm().textContent, /Also schedule the next time/);
});

// The one care of the garden, planned for 23 December from its row.
async function scheduled(t) {
  await openGarden(t);
  await openPanel();
  await press('Schedule Hoe the rows');
  await change(field('Date'), '2026-12-23');
  await press('Add to calendar');
}

test('Schedule plans the care for a day', async (t) => {
  await scheduled(t);
  const [write] = f().addWrites;
  assert.equal(write.done, false);
  assert.equal(write.details.plannedDate, '2026-12-23');
  assert.deepEqual(write.details.care, { ruleId: 'hoe', cropIds: ['type-a'], areaIds: ['area-a'] });
  assert.equal(f().activities[0].status, 'planned');
});

test('the row of a care planned for a day says its day and is recorded from there', async (t) => {
  await scheduled(t);
  const [lines] = careRows();
  assert.equal(lines[4], 'In the calendar · Dec 23, 2026');
  assert.ok(button('Record done'));
  assert.equal(button('Schedule Hoe the rows'), undefined);
});

// The dialog that records as done the care the calendar plans for yesterday.
const openPlanned = (t) => openRecord(t, { activities: [plannedCare('planned', '2026-12-19')] });

// The care the calendar plans, recorded as done with a note and its next time ticked.
async function completedWithNext(t) {
  await openPlanned(t);
  await tick(field('Also schedule the next time: Jan 3, 2027'));
  await change(field('Notes'), 'After the rain');
  await send();
}

test('Record done on care the calendar plans names its places, with nothing to tick', async (t) => {
  await openPlanned(t);
  assert.deepEqual(openDialogs().at(-1), 'Record care as done');
  // Its places are the ones planned: there is nothing to tick.
  assert.match(currentForm().textContent, /Herbs · area 1/);
  assert.equal(currentForm().querySelector('fieldset fieldset'), null);
  assert.equal(field('Also schedule the next time: Jan 3, 2027').checked, false);
});

test('Record done completes the care in the calendar', async (t) => {
  await completedWithNext(t);
  assert.deepEqual(openDialogs(), ['Today’s work']);
  const [completion] = f().completionWrites;
  assert.equal(completion.current.id, 'planned');
  assert.deepEqual(completion.details, { date: '2026-12-20', title: 'Hoe the rows', notes: 'After the rain' });
});

test('care completed in the calendar can plan its next time', async (t) => {
  await completedWithNext(t);
  const [again] = f().addWrites;
  assert.equal(again.done, false);
  assert.deepEqual(again.details, {
    gardenId: garden.id,
    bedId: 'bed-a',
    activityType: 'care',
    plannedDate: '2027-01-03',
    title: 'Hoe the rows',
    notes: '',
    workRecap: 'Break the crust between the rows.',
    workItems: [],
    care: { ruleId: 'hoe', cropIds: ['type-a'], areaIds: ['area-a'] },
  });
  assert.deepEqual(
    f().activities.map(({ status, plannedDate }) => [status, plannedDate]),
    [
      ['completed', '2026-12-19'],
      ['planned', '2027-01-03'],
    ],
  );
  // The next time is in the calendar, past the days the list looks ahead.
  assert.equal(careSection(), undefined);
});

test('the day the care is moved to moves its next time with it', async (t) => {
  await openGarden(t);
  await openPanel();
  await press('Record Hoe the rows as done');
  assert.ok(field('Also schedule the next time: Jan 3, 2027'));
  await change(field('Date'), '2026-12-15');
  await tick(field('Also schedule the next time: Dec 29, 2026'));
  await send();
  assert.deepEqual(
    f().addWrites.map(({ details, done }) => [details.plannedDate, done]),
    [
      ['2026-12-15', true],
      ['2026-12-29', false],
    ],
  );
});

// Today’s work of a garden whose crop asks for a top dressing, with a fertilizer in the catalogue.
async function openFeed(t) {
  await openGarden(t, { rules: [feed], productCatalogue });
  await openPanel();
}

test('a top dressing takes a material: the kind of product its care names, which has no dose of its own', async (t) => {
  await openFeed(t);
  assert.equal(careRows()[0].at(-1), 'Kind of product: Fertilizers');
  await press('Record Feed the plants as done');
  // The kind of product the care names is chosen; a kind alone has no dose of its own.
  assert.equal(field('Material').value, 'fertilizers');
  assert.deepEqual(
    [...field('Material').options].map((option) => option.textContent),
    ['None', 'Fertilizers', 'Tomato feed'],
  );
  assert.match(currentForm().textContent, /Amount for 1 m²/);
  assert.equal(labelled('Amount for Herbs').value, '0');
  await send();
  assert.equal(alertText(), 'Enter the amount of the material for each bed, or choose no material.');
});

test('a product’s own dose fills the amount for the ground ticked', async (t) => {
  await openFeed(t);
  await press('Record Feed the plants as done');
  // 80 g a square metre on one square metre.
  await change(field('Material'), 'tomato-feed');
  assert.equal(labelled('Amount for Herbs').value, '80');
  await send();
  assert.deepEqual(f().addWrites[0].details.amendments, [
    {
      id: 'area-a:fertilizer:product',
      kind: 'fertilizer',
      name: 'Tomato feed',
      categoryId: 'fertilizers',
      productId: 'tomato-feed',
      grams: 80,
      fullDose: 80,
      areaIds: ['area-a'],
    },
  ]);
  assert.equal(f().activities[0].completedAmendments.length, 1);
});

// The top dressing planned from its row, with 120 g typed for the bed.
async function feedScheduled(t) {
  await openFeed(t);
  await press('Schedule Feed the plants');
  await change(labelled('Amount for Herbs'), '120');
  await press('Add to calendar');
}

test('an amount typed for a kind of product is kept', async (t) => {
  await feedScheduled(t);
  const [line] = f().addWrites[0].details.amendments;
  assert.deepEqual(
    [line.id, line.name, line.productId, line.grams],
    ['area-a:fertilizer:category', 'Fertilizers', undefined, 120],
  );
});

test('a top dressing planned with its amount is recorded as done from its row', async (t) => {
  await feedScheduled(t);
  await press('Record done');
  await send();
  assert.equal(f().completionWrites.length, 1);
  assert.equal(careSection(), undefined);
});

test('a top dressing with no material chosen is saved without one', async (t) => {
  await openGarden(t, { rules: [feed], productCatalogue });
  await openPanel();
  await press('Record Feed the plants as done');
  await change(field('Material'), '');
  assert.equal(labelled('Amount for Herbs'), null);
  await send();
  assert.equal('amendments' in f().addWrites[0].details, false);
});

test('a row of two beds saves one care activity for each, with the amount of each bed', async (t) => {
  await openGarden(t, { layout: twoBeds, rules: [feed], productCatalogue });
  await openPanel();
  assert.deepEqual(careRows()[0].slice(3, 5), ['Herbs · area 1', 'Roots · area 1']);
  await press('Record Feed the plants as done');
  await change(field('Material'), 'tomato-feed');
  assert.equal(labelled('Amount for Herbs').value, '80');
  assert.equal(labelled('Amount for Roots').value, '160');
  await send();
  assert.deepEqual(
    f().addWrites.map(({ details }) => [details.bedId, details.care.areaIds, details.amendments[0].grams]),
    [
      ['bed-a', ['area-a'], 80],
      ['bed-b', ['area-b'], 160],
    ],
  );
  assert.equal(new Set(f().addWrites.map(({ request }) => request)).size, 2);
  assert.equal(careSection(), undefined);
});

test('a bed left unticked keeps its care to do', async (t) => {
  await openGarden(t, { layout: twoBeds });
  await openPanel();
  await press('Record Hoe the rows as done');
  await tick(areaBox('Roots'));
  await send();
  assert.deepEqual(
    f().addWrites.map(({ details }) => details.bedId),
    ['bed-a'],
  );
  assert.deepEqual(careRows()[0].slice(3, 5), ['Roots · area 1', 'To do']);
});

// The care of two beds recorded as done, where the save of the second bed fails.
async function halfSaved(t) {
  let calls = 0;
  await openRecord(t, {
    layout: twoBeds,
    addSave: () => {
      calls += 1;
      if (calls === 2) throw new TypeError('Failed to fetch');
    },
  });
  await send();
}

test('when a bed could not be saved the dialog stays, saying how many were', async (t) => {
  await halfSaved(t);
  assert.deepEqual(openDialogs().at(-1), 'Record care as done');
  assert.match(currentForm().textContent, /1 of 2 saved\. Try again to save the rest\./);
  assert.ok(alertText().length > 0);
  // What was asked is held as it was sent.
  assert.equal(currentForm().querySelector('fieldset').disabled, true);
  assert.equal(f().activities.length, 1);
  // The bed saved has left the row behind the dialog.
  assert.deepEqual(careRows()[0].slice(3, 5), ['Roots · area 1', 'To do']);
});

test('Try again, after a bed could not be saved, saves only what is left', async (t) => {
  await halfSaved(t);
  await press('Try again');
  assert.deepEqual(openDialogs(), ['Today’s work']);
  const writes = f().addWrites;
  assert.deepEqual(
    writes.map(({ details }) => details.bedId),
    ['bed-a', 'bed-b', 'bed-b'],
  );
  // The bed sent again is the same request, so nothing is written twice.
  assert.equal(writes[1].request, writes[2].request);
  assert.notEqual(writes[0].request, writes[1].request);
  assert.equal(f().activities.length, 2);
  assert.equal(careSection(), undefined);
});

test('when nothing could be saved the dialog stays open on its fields', async (t) => {
  await openGarden(t, {
    addSave: () => {
      throw new TypeError('Failed to fetch');
    },
  });
  await openPanel();
  await press('Record Hoe the rows as done');
  await send();
  assert.ok(alertText().length > 0);
  assert.doesNotMatch(currentForm().textContent, /saved\. Try again/);
  assert.equal(currentForm().querySelector('fieldset').disabled, false);
  assert.ok(button('Record done'));
  await press('Cancel');
  assert.deepEqual(openDialogs(), ['Today’s work']);
  assert.equal(careRows().length, 1);
});

test('the only care of the list, saved in two steps, keeps its dialog when the second step fails', async (t) => {
  let calls = 0;
  await openGarden(t, {
    addSave: () => {
      calls += 1;
      if (calls === 2) throw new TypeError('Failed to fetch');
    },
  });
  await openPanel();
  await press('Record Hoe the rows as done');
  await tick(field('Also schedule the next time: Jan 3, 2027'));
  await send();

  // The care is done, so the list behind has nothing left; its next time is still to save.
  assert.deepEqual(openDialogs(), ['Today’s work', 'Record care as done']);
  assert.match(currentForm().textContent, /1 of 2 saved\. Try again to save the rest\./);
  assert.ok(alertText().length > 0);
  await press('Try again');
  assert.deepEqual(openDialogs(), ['Today’s work']);
  assert.deepEqual(
    f().activities.map(({ status, plannedDate }) => [status, plannedDate]),
    [
      ['completed', '2026-12-20'],
      ['planned', '2027-01-03'],
    ],
  );
  assert.equal(panel().querySelector('p').textContent, 'Nothing is planned for today and nothing is overdue.');
});

test('a care just recorded stands over a read of the work that started before it', async (t) => {
  await openGarden(t);
  await openPanel();
  let release;
  f().timelineLoad = () => new Promise((resolve) => (release = resolve));
  await act(async () => void queries().refetchQueries({ queryKey: ['garden', garden.id, 'work'], exact: true }));
  assert.ok(release, 'a read of the work is on its way');
  // Only that read waits: the one the save asks for answers at once.
  f().timelineLoad = undefined;
  await press('Record Hoe the rows as done');
  await send();
  // The read saw the work as it was before the save, and answers after it.
  const saved = f().activities;
  f().activities = [];
  await act(async () => release());
  await settle();
  f().activities = saved;
  assert.equal(careSection(), undefined, 'the care is not asked for again');
});

test('the dialog closed with nothing typed closes at once', async (t) => {
  await openRecord(t);
  await escape();
  assert.deepEqual(openDialogs(), ['Today’s work'], 'with nothing typed it closes at once');
});

test('Cancel closes the dialog without asking, whatever was changed', async (t) => {
  await openGarden(t);
  await openPanel();
  await press('Schedule Hoe the rows');
  await tick(areaBox('Herbs'));
  await press('Cancel');
  assert.deepEqual(openDialogs(), ['Today’s work'], 'Cancel was the person’s choice');
});

// The dialog that records the care as done, with a note typed and Escape pressed.
async function typedThenEscape(t) {
  await openRecord(t);
  await change(field('Notes'), 'Dry ground');
  await escape();
}

test('the dialog closed with something typed asks first, where Stay keeps what was typed', async (t) => {
  await typedThenEscape(t);
  assert.ok(openDialogs().includes('Unsaved changes'));
  await press('Stay');
  assert.deepEqual(openDialogs(), ['Today’s work', 'Record care as done']);
  assert.equal(field('Notes').value, 'Dry ground');
});

test('Save and leave, asked of the dialog, records the care with what was typed', async (t) => {
  await typedThenEscape(t);
  await press('Save and leave');
  assert.deepEqual(openDialogs(), ['Today’s work']);
  assert.deepEqual(
    f().addWrites.map(({ details }) => details.notes),
    ['Dry ground'],
  );
});

test('on a phone the care is recorded from the Activities tab', async (t) => {
  t.after(emulatePhone());
  await openGarden(t);
  await press('Activities');
  await press('Record Hoe the rows as done');
  assert.deepEqual(openDialogs(), ['Record care as done']);
  await send();
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().addWrites.length, 1);
  assert.equal(f().activities[0].status, 'completed');
});

// On a phone, the dialog that plans the one care of the garden, opened from the Activities tab.
async function openScheduleOnPhone(t) {
  t.after(emulatePhone());
  await openGarden(t);
  await press('Activities');
  await press('Schedule Hoe the rows');
}

test('on a phone the dialog is a page of its own', async (t) => {
  await openScheduleOnPhone(t);
  const page = document.querySelector('dialog[open]');
  assert.ok(shownAsPage(page));
  assert.equal(page.querySelector('h2').textContent, 'Schedule care');
});

test('on a phone the back arrow of the dialog asks before typed text is lost', async (t) => {
  await openScheduleOnPhone(t);
  await change(field('Notes'), 'After the rain');
  await press('Close');
  assert.ok(openDialogs().includes('Unsaved changes'));
  await press('Discard and leave');
  assert.deepEqual(openDialogs(), []);
  assert.deepEqual(f().addWrites ?? [], []);
});

test('on a phone the only care of the list keeps its page when its second step fails', async (t) => {
  t.after(emulatePhone());
  let calls = 0;
  await openGarden(t, {
    addSave: () => {
      calls += 1;
      if (calls === 2) throw new TypeError('Failed to fetch');
    },
  });
  await press('Activities');
  await press('Record Hoe the rows as done');
  await tick(field('Also schedule the next time: Jan 3, 2027'));
  await send();
  assert.deepEqual(openDialogs(), ['Record care as done']);
  assert.match(currentForm().textContent, /1 of 2 saved\. Try again to save the rest\./);
  await press('Try again');
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().activities.length, 2);
});

// A care done in two, asked all winter: a net laid, then taken down as the season ends.
const net = rule({
  id: 'net',
  kind: 'protection',
  name: 'Lay the net',
  notes: '',
  repeat_days: null,
  start_month: 12,
  end_month: 1,
  then_name: 'Take the net down',
  then_days: null,
});

// What each save asked for: its title, day, step, and whether it is done.
const added = () =>
  f().addWrites.map(({ details, done }) => [details.title, details.plannedDate, details.care.step, done]);

test('Schedule on a care done in two puts both its steps in the calendar, each on its day', async (t) => {
  await openGarden(t, { rules: [net] });
  await openPanel();
  assert.match(careSection().textContent, /Then, at the end of the season: Take the net down/);
  await press('Schedule Lay the net');
  assert.equal(field('Also schedule: Take the net down').checked, true);
  assert.equal(field('Date of the second step').value, '2027-01-31');
  await change(field('Date of the second step'), '2026-12-19');
  await press('Add to calendar');
  assert.equal(fieldError('Date of the second step'), 'The second step cannot come before the first.');
  await change(field('Date of the second step'), '2027-01-15');
  await press('Add to calendar');

  assert.deepEqual(openDialogs(), ['Today’s work']);
  assert.deepEqual(added(), [
    ['Lay the net', '2026-12-20', undefined, false],
    ['Take the net down', '2027-01-15', 2, false],
  ]);
});

test('the first step recorded as done can leave the second one out', async (t) => {
  await openGarden(t, { rules: [net] });
  await openPanel();
  await press('Record Lay the net as done');
  await tick(field('Also schedule: Take the net down'));
  assert.equal(field('Date of the second step').disabled, true);
  await send();
  assert.deepEqual(added(), [['Lay the net', '2026-12-20', undefined, true]]);
});

test('in Italian, the dialog says the day of the next time and how many beds were saved', async (t) => {
  let calls = 0;
  await openGarden(t, {
    locale: 'it',
    layout: twoBeds,
    addSave: () => {
      calls += 1;
      if (calls === 2) throw new TypeError('Failed to fetch');
    },
  });
  await click('Menu');
  await press('Lavori di oggi');
  await press('Registra come fatta: Hoe the rows');
  assert.ok(field('Programma anche la prossima: 3 gen 2027'));
  await send();
  assert.match(currentForm().textContent, /Salvate 1 di 2\. Riprova per salvare le altre\./);
});
