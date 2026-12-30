/*
 * An area planted a part at a time in the plan of its draft: the turns of its card, their dates, what
 * happens to them when one is planted on another day, and closing the draft after the last.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  button,
  change,
  choosePlanDate,
  click,
  currentForm,
  disclosureNote,
  draftAction,
  editDraft,
  emulatePhone,
  f,
  field,
  open,
  planCalendar,
  planCards,
  rowButton,
  submit,
  transplantReadinessFixture,
} from '../../support/ui/workspace.mjs';

const card = () =>
  [...document.querySelectorAll('details[data-draft-activity-card]')].find((item) =>
    /^(Transplant|Trapianto)/.test(item.querySelector(':scope > summary').textContent),
  );

const turnList = () => card().querySelector('section[aria-label="Turns"], section[aria-label="Turni"]');
const turns = () => [...turnList().querySelectorAll('ol > li')];
const suggested = (turn) => /Use suggested date · (\w+ \d+)/.exec(turn.textContent)?.[1];
const chosen = (turn) => /Selected date · (\w+ \d+)/.exec(turn.textContent)?.[1];
const dateField = (number) => turnList().querySelectorAll('input[type="date"]')[number - 1];

const openCard = async () => {
  if (!card().open) await act(async () => card().querySelector(':scope > summary').click());
};

const pressIn = (node, label) => act(async () => rowButton(node, label).click());

/* Twenty plants in three turns, 14 days apart, in a transplanting season of April and May. */
function inTurns({ succession = { turns: 3 }, days = 14 } = {}) {
  const fixture = transplantReadinessFixture();
  const area = { ...patternArea('single', { lengthCm: 125, rowCount: 5 }), succession };
  const bed = { ...fixture.bed, lengthCm: 150, areaPlan: patternPlan(area) };
  fixture.drafts[0].document.beds = [bed];
  fixture.garden.beds = [{ ...bed, areaPlan: undefined }];
  if (days) fixture.references.plant_guidance.at(-1).succession_days = days;
  return fixture;
}

async function openPlan(t, now, fixture = inTurns(), phone = false) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(`${now}T10:00:00Z`) });
  await open(fixture);
  // A phone has the drafts in a page of their own.
  if (phone) {
    await click('Drafts');
    await click('Go to draft');
  } else await editDraft();
  await click('Plan draft');
  await openCard();
}

test('the card lists the turns with their plants and a date each, one after the other', async (t) => {
  await openPlan(t, '2026-03-10');
  assert.equal(planCards('Transplant').length, 1, 'one card for the whole area');
  assert.deepEqual(
    turns().map((turn) => turn.querySelector('p').textContent),
    ['Turn 1 of 3 · 7 plants', 'Turn 2 of 3 · 7 plants', 'Turn 3 of 3 · 6 plants'],
  );
  assert.deepEqual(turns().map(suggested), ['Apr 4', 'Apr 18', 'May 2']);
  await click('Use suggested dates');
  assert.deepEqual(turns().map(chosen), ['Apr 4', 'Apr 18', 'May 2']);
  await click('Schedule activities');
  const work = f().activities.filter((activity) => activity.activityType === 'transplant');
  assert.deepEqual(
    work.map((activity) => [activity.plannedDate, activity.transplantBatch.positions.length]),
    [
      ['2026-04-04', 7],
      ['2026-04-18', 7],
      ['2026-05-02', 6],
    ],
  );
  assert.equal(new Set(work.flatMap((activity) => activity.transplantBatch.positions)).size, 20, 'no plant twice');
  assert.match(work[1].title, /turn 2 of 3$/);
  assert.match(JSON.stringify(work[1].workItems), /7 .*turn 2 of 3/);
});

test('a date chosen for a turn moves the ones suggested after it', async (t) => {
  await openPlan(t, '2026-03-10');
  await change(dateField(1), '2026-04-11');
  assert.equal(chosen(turns()[0]), 'Apr 11');
  assert.deepEqual(turns().slice(1).map(suggested), ['Apr 25', 'May 9']);
  await pressIn(turns()[1], 'Use suggested date');
  assert.equal(chosen(turns()[1]), 'Apr 25');
});

/* On 9 April, turn 1 on the calendar for 4 April and turn 2 for 18 April. */
async function twoScheduled(t, phone) {
  await openPlan(t, '2026-04-09', inTurns(), phone);
  await change(dateField(1), '2026-04-04');
  await pressIn(card(), 'Schedule');
  await openCard();
  await change(dateField(1), '2026-04-18');
  await pressIn(card(), 'Schedule');
}

/* Records turn 1 as planted today, 9 April: five days late. */
async function plantFirstTurn() {
  await choosePlanDate(card(), '2026-04-04');
  await pressIn(card(), 'Record done');
  await act(async () => field('I confirm').click());
  await submit();
  await openCard();
}

/* Turn 1 planted on 9 April, five days late, with turn 2 on the calendar for 18 April: its suggested date is now 25 April. */
async function plantedLate(t, phone) {
  await twoScheduled(t, phone);
  await plantFirstTurn();
}

const scheduledTurn = () => f().activities.find((activity) => activity.status === 'planned');

test('the card of a turn planted late says the day it was done and what is left', async (t) => {
  await plantedLate(t);
  const planted = f().activities.find((activity) => activity.status === 'completed');
  assert.equal(planted.completedDate, '2026-04-09');
  assert.match(turns()[0].textContent, /Turn 1 of 3 · 7 plants · Completed · Apr 9/);
  assert.deepEqual(
    turns().map((turn) => / · Completed · /.test(turn.textContent)),
    [true, false, false],
    'only the turn done says so',
  );
  assert.equal(
    disclosureNote('Transplant · Type A · Area 1', card()),
    '7 scheduled · 7 transplanted · 6 awaiting a date',
    'its card says what is left',
  );
  await pressIn(turns()[0], 'Show its plants');
  assert.match(card().textContent, /Apr 9, 2026Completed · 7 transplanted/);
});

test('a turn planted late leaves a scheduled one on its day, which says the date now suggested', async (t) => {
  await twoScheduled(t);
  assert.doesNotMatch(turnList().textContent, /its suggested date is now/);
  await plantFirstTurn();
  assert.match(turns()[1].textContent, /Scheduled · Apr 18.*its suggested date is now Apr 25/);
  assert.equal(scheduledTurn().plannedDate, '2026-04-18');
});

test('a scheduled turn moved to its suggested date takes the undated one after it along', async (t) => {
  await plantedLate(t);
  assert.equal(suggested(turns()[2]), 'May 2');
  await pressIn(turns()[1], 'Move to suggested date · Apr 25');
  assert.equal(scheduledTurn().plannedDate, '2026-04-25');
  assert.doesNotMatch(turnList().textContent, /its suggested date is now/);
  assert.equal(suggested(turns()[2]), 'May 9');
});

const plants = () => [...card().querySelectorAll('button[aria-label^="Type A, row"]')];
const shownDay = () => planCalendar(card()).querySelector('button[aria-pressed="true"]')?.getAttribute('aria-label');

/* Opens the plants of turn 2 to change them, and takes one away without saving. */
async function changePlants() {
  await pressIn(turns()[1], 'Show its plants');
  await pressIn(card(), 'Edit scheduled batch');
  await act(async () =>
    plants()
      .find((plant) => plant.getAttribute('aria-pressed') === 'true')
      .click(),
  );
}

test('a scheduled turn whose plants are being changed is not moved until they are saved or left', async (t) => {
  await plantedLate(t);
  await changePlants();
  assert.match(turns()[1].textContent, /its suggested date is now Apr 25/);
  assert.equal(rowButton(turns()[1], 'Move to suggested date'), undefined);
  await pressIn(card(), 'Cancel');
  assert.ok(rowButton(turns()[1], 'Move to suggested date · Apr 25'));
});

test('a scheduled turn whose plants are being changed is not recorded until they are saved or left', async (t) => {
  await plantedLate(t);
  await changePlants();
  assert.equal(rowButton(turns()[1], 'Record turn 2'), undefined);
  await pressIn(card(), 'Cancel');
  assert.ok(rowButton(turns()[1], 'Record turn 2'));
});

test('on a phone too a turn whose plants are being changed waits to be moved or recorded', async (t) => {
  t.after(emulatePhone());
  await plantedLate(t, true);
  await changePlants();
  assert.match(turns()[1].textContent, /its suggested date is now Apr 25/);
  assert.equal(rowButton(turns()[1], 'Move to suggested date'), undefined);
  assert.equal(rowButton(turns()[1], 'Record turn 2'), undefined);
  await pressIn(card(), 'Cancel');
  assert.ok(rowButton(turns()[1], 'Move to suggested date · Apr 25'));
  assert.ok(rowButton(turns()[1], 'Record turn 2'));
});

test('a move that is refused leaves the card on the day it showed', async (t) => {
  await plantedLate(t);
  await pressIn(turns()[0], 'Show its plants');
  assert.match(shownDay(), /^Apr 9, 2026/);
  f().failing('reviseTransplant');
  await pressIn(turns()[1], 'Move to suggested date · Apr 25');
  await openCard();
  assert.equal(f().activities.find((activity) => activity.status === 'planned').plannedDate, '2026-04-18');
  assert.match(shownDay(), /^Apr 9, 2026/);
});

test('each turn is recorded on its own, on the day it was planted', async (t) => {
  await openPlan(t, '2026-05-20');
  await pressIn(turns()[0], 'Record turn 1');
  await change(field('Date'), '2026-05-03');
  await act(async () => field('I confirm').click());
  await submit();
  await openCard();
  assert.match(turns()[0].textContent, /Turn 1 of 3 · 7 plants · Completed · May 3/);
  assert.equal(rowButton(turns()[0], 'Record turn 1'), undefined, 'a turn done is not recorded again');
  await change(dateField(1), '2026-05-10');
  await pressIn(card(), 'Schedule');
  await pressIn(turns()[1], 'Record turn 2');
  await change(field('Date'), '2026-05-17');
  await act(async () => field('I confirm').click());
  await submit();
  assert.deepEqual(
    f().activities.map(({ status, completedDate, completedTransplantPositions }) => [
      status,
      completedDate,
      completedTransplantPositions.length,
    ]),
    [
      ['completed', '2026-05-03', 7],
      ['completed', '2026-05-17', 7],
    ],
  );
  await openCard();
  assert.ok(rowButton(turns()[2], 'Record turn 3'));
});

test('a crop without days between turns asks for them', async (t) => {
  await openPlan(t, '2026-03-10', inTurns({ days: null }));
  assert.deepEqual(turns().map(suggested), ['Apr 4', undefined, undefined]);
  assert.match(turnList().textContent, /the catalogue has no days between turns for this crop/);
});

test('a crop without days between turns takes those written in the area', async (t) => {
  await openPlan(t, '2026-03-10', inTurns({ succession: { turns: 3, intervalDays: 21 }, days: null }));
  assert.deepEqual(turns().map(suggested), ['Apr 4', 'Apr 25', 'May 16']);
  assert.doesNotMatch(turnList().textContent, /the catalogue has no days between turns for this crop/);
});

test('the days written in the area come before those of the catalogue', async (t) => {
  await openPlan(t, '2026-03-10', inTurns({ succession: { turns: 3, intervalDays: 21 } }));
  assert.deepEqual(turns().map(suggested), ['Apr 4', 'Apr 25', 'May 16']);
});

test('the turns that do not fit in the season are said', async (t) => {
  await openPlan(t, '2026-03-10', inTurns({ succession: { turns: 3, intervalDays: 42 } }));
  assert.deepEqual(turns().map(suggested), ['Apr 4', 'May 16', undefined]);
  assert.match(turnList().textContent, /Only 2 turns fit in the transplanting season/);
});

test('a scheduled turn taken back is the same turn again', async (t) => {
  await openPlan(t, '2026-03-10');
  await click('Use suggested dates');
  await click('Schedule activities');
  await click('Plan draft');
  await openCard();
  await choosePlanDate(card(), '2026-04-18');
  await pressIn(card(), 'Move back to draft');
  await openCard();
  assert.match(turns()[1].textContent, /^Turn 2 of 3 · 7 plants(?! · Scheduled)/);
  assert.match(turns()[2].textContent, /Scheduled · May 2/);
  assert.equal(f().activities.length, 2);
});

test('direct sowing turns the area back into one planting', async (t) => {
  await openPlan(t, '2026-03-10');
  await pressIn(card(), 'Direct sowing');
  assert.equal(planCards('Transplant').length, 0);
  const [saved] = f().drafts[0].document.beds[0].areaPlan.areas;
  assert.equal('succession' in saved, false);
});

test('recording the whole draft at once warns that every turn counts as planted', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-04-10T10:00:00Z') });
  await open(inTurns());
  await editDraft();
  await draftAction('Record this draft without scheduling');
  assert.match(currentForm().textContent, /counts all their plants as planted/);
});

test('the turns are in Italian, on a phone too', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...inTurns(), locale: 'it' });
  await click('Bozze');
  await click('Vai alla bozza');
  await click('Pianifica bozza');
  await openCard();
  assert.match(turns()[0].textContent, /Turno 1 di 3 · 7 piante/);
  assert.match(turnList().textContent, /Ogni data segue da quella del turno precedente/);
  assert.ok(button('Usa le date suggerite'));
});
