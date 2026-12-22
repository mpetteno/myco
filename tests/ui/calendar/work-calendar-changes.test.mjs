/*
 * What reaches the full work calendar: a save made from it on another garden's entry, a garden
 * shared or deleted in the app, an entry opened, and a plan asked for from the seasonal
 * guidance while the work is read.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { queries } from '../../support/ui/dom.mjs';
import {
  agendaEntry,
  agendaText,
  alerts,
  chooseScope,
  openCalendar,
  openTwoGardens,
  pickGarden,
  settle,
  task,
  until,
} from '../../support/ui/work-calendar.mjs';
import {
  act,
  adviceCatalogue,
  adviceReferences,
  button,
  click,
  f,
  garden,
  open,
  visible,
} from '../../support/ui/workspace.mjs';

const listed = { todo: "red: the calendar's record and gardens as the app has them (Stage 6zj)" };

test("a record of this garden is listed once over every garden's work", listed, async (t) => {
  await openTwoGardens(t);
  await chooseScope('all');
  assert.equal(agendaText().match(/Record existing/g)?.length, 1, agendaText());
});

// Presses a button of the agenda's entry that matches `pattern`.
async function pressInEntry(pattern, label) {
  const entry = agendaEntry(pattern);
  assert.ok(entry, `No entry ${pattern} in ${agendaText()}`);
  const target = [...entry.querySelectorAll('button')].find((item) => item.textContent === label);
  await act(async () => target.click());
  await settle();
}

const otherSave = { todo: "red: a save on another garden's entry reaches the full calendar (Stage 6zj)" };

test('an activity of another garden cancelled from the full calendar leaves its agenda', otherSave, async (t) => {
  await openTwoGardens(t);
  await chooseScope('all');
  await pressInEntry(/Water there/, 'Open activity');
  await click('Cancel planned activity');
  await settle();
  const form = document.querySelector('dialog[open] form');
  await act(async () => form.requestSubmit());
  await settle();
  assert.equal(f().tasks.find((item) => item.id === 'there').status, 'cancelled');
  await click('Back to work calendar');
  await settle();
  assert.doesNotMatch(agendaText(), /Water there/);
  assert.match(agendaText(), /Water here/);
});

const orchard = { ...garden, id: 'garden-b', name: 'Orchard' };

test(
  'a garden shared after the calendar read the list, then chosen, shows its own work on its calendar',
  listed,
  async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
    await open({
      garden,
      gardens: [garden],
      tasks: [task('here', garden.id, 'Water here'), task('orchard', orchard.id, 'Water orchard')],
    });
    await openCalendar();
    assert.match(agendaText(), /Water here/);
    await click('Back to garden');
    await settle();
    f().gardens = [garden, orchard];
    await pickGarden('Garden', 'Orchard');
    await openCalendar();
    assert.equal(alerts(), '');
    assert.match(agendaText(), /Water orchard/);
  },
);

test("a garden deleted in the app is no longer covered by another garden's calendar", listed, async (t) => {
  await openTwoGardens(t, { gardenDeletions: [] });
  await chooseScope('all');
  assert.match(agendaText(), /Water there/);
  await click('Back to garden');
  await settle();
  await pickGarden('Garden', 'Other garden');
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  await settle();
  const row = visible('button').find(
    (item) => item.textContent.startsWith('Garden') && !/settings/i.test(item.textContent),
  );
  if (row) await act(async () => row.click());
  await until(() => !!button('Choose garden. Current garden: Garden.'));
  await openCalendar();
  await chooseScope('all');
  assert.doesNotMatch(agendaText(), /Water there/);
  assert.match(agendaText(), /Water here/);
});

const openGarden = { todo: "red: the open garden is never gone from the calendar's list (Stage 6zj)" };

test(
  "the open garden's calendar shows its work from a list read before the garden was there",
  openGarden,
  async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
    await open({ garden, gardens: [garden, orchard], tasks: [task('orchard', orchard.id, 'Water orchard')] });
    await pickGarden('Garden', 'Orchard');
    // The list as a read before Orchard was made or shared would have answered.
    await act(async () => queries().setQueryData(['garden', 'list'], [garden]));
    await openCalendar();
    assert.equal(alerts(), '');
    assert.match(agendaText(), /Water orchard/);
  },
);

test('an entry that cannot be opened says why, and a second press while it opens does nothing', async (t) => {
  await openTwoGardens(t);
  let fail;
  let reads = 0;
  f().historyLoad = () => {
    reads += 1;
    return new Promise((resolve, reject) => (fail = () => reject(Error('offline'))));
  };
  const openHistory = () =>
    [...agendaEntry(/Record existing/).querySelectorAll('button')].find((item) => item.textContent === 'Open history');
  await act(async () => openHistory().click());
  await act(async () => openHistory().click());
  assert.equal(reads, 1, 'one read for two presses');
  await act(async () => fail());
  await settle();
  assert.match(alerts(), /Could not connect/);
});

test('a plan asked for from the seasonal guidance while the work is read waits for it', async (t) => {
  const located = { ...garden, location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' } };
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({ garden: located, references: adviceReferences(), catalogue: adviceCatalogue() });
  await openCalendar();
  await click('Seasonal guidance');
  await click('Annual view');
  t.mock.timers.tick(2 * 60 * 1000);
  let release;
  f().timelineLoad = () => new Promise((resolve) => (release = resolve));
  const calendarShown = () => visible('[data-workspace-screen="calendar"]').length === 1;
  await click('Plan an activity');
  await settle();
  assert.ok(release, 'the work older than a minute is read again');
  assert.ok(calendarShown(), 'the plan waits while the work is read');
  await act(async () => release());
  await settle();
  assert.ok(!calendarShown(), 'once the work is read, the plan leaves the calendar for a draft');
});

test('a read of the list of gardens that the store makes on its own and that fails says nothing', async (t) => {
  await openTwoGardens(t);
  const refused = Promise.reject(Error('offline'));
  refused.catch(() => {});
  f().gardenListGate = refused;
  await act(async () =>
    queries()
      .refetchQueries({ queryKey: ['garden', 'list'] })
      .catch(() => {}),
  );
  await settle();
  assert.equal(alerts(), '');
  assert.match(agendaText(), /Water here/);
});
