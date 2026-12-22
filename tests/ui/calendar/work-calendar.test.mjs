/*
 * The full work calendar over several gardens: the scope's work and names, what it reads and
 * when, and what it says when a read fails.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { queries } from '../../support/ui/dom.mjs';
import { act, change, click, f, garden, open, visible } from '../../support/ui/workspace.mjs';

const other = { ...garden, id: 'other-garden', name: 'Other garden' };

const task = (id, gardenId, title) => ({
  id,
  title,
  gardenId,
  bedId: garden.beds[0].id,
  bedName: 'Bed one',
  activityType: 'care',
  plannedDate: '2026-12-10',
  notes: '',
  status: 'planned',
  order: 1,
  version: 1,
});

const agendaText = () => visible('section[aria-label="Work agenda"]')[0]?.textContent ?? '';

const alerts = () =>
  visible('[data-workspace-screen="calendar"] [role="alert"]')
    .map((item) => item.textContent)
    .join(' | ');

const settle = async () => {
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
};

// This garden's workspace with one planned activity in each of two gardens, on the full calendar.
async function openTwoGardens(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({
    garden,
    gardens: [garden, other],
    tasks: [task('here', garden.id, 'Water here'), task('there', other.id, 'Water there')],
  });
  await click('App menu');
  await click('Calendar');
  await settle();
}

async function chooseScope(value) {
  if (!visible('#work-gardens').length) await click('Filters');
  await change(visible('#work-gardens')[0], value);
  await settle();
}

const gardenChoices = () =>
  visible('fieldset')
    .find((fieldset) => fieldset.querySelector('legend')?.textContent === 'Choose gardens')
    .querySelectorAll('input[type="checkbox"]');

test("the full calendar shows this garden's work, then every garden's with its name, then the chosen gardens'", async (t) => {
  await openTwoGardens(t);
  assert.match(agendaText(), /Water here/);
  assert.doesNotMatch(agendaText(), /Water there/);
  await chooseScope('all');
  assert.match(agendaText(), /Water here/);
  assert.match(agendaText(), /Water there/);
  assert.match(agendaText(), /Other garden · Bed one/);
  await chooseScope('selected');
  const [current, chosen] = gardenChoices();
  await act(async () => chosen.click());
  await act(async () => current.click());
  await settle();
  assert.doesNotMatch(agendaText(), /Water here/);
  assert.match(agendaText(), /Water there/);
  const beds = [...visible('#work-bed')[0].options].map((option) => option.value);
  assert.ok(beds.includes(`${other.id}:${garden.beds[0].id}`), beds.join(', '));
  assert.ok(!beds.includes(`${garden.id}:${garden.beds[0].id}`), beds.join(', '));
});

const shownAgain = { todo: 'red: the full calendar shown again reads as the store says (Stage 6zj)' };

test(
  'the full calendar shown again within a minute reads nothing, and later keeps its work on screen while it reads',
  shownAgain,
  async (t) => {
    await openTwoGardens(t);
    const reads = f().workReads;
    await click('Seasonal guidance');
    await click('Work');
    await settle();
    assert.equal(f().workReads, reads, 'shown again within a minute, nothing is read');
    assert.match(agendaText(), /Water here/);
    await click('Seasonal guidance');
    t.mock.timers.tick(2 * 60 * 1000);
    let release;
    f().timelineLoad = () => new Promise((resolve) => (release = resolve));
    await click('Work');
    await settle();
    assert.ok(f().workReads > reads, 'older than a minute, it is read again');
    assert.match(agendaText(), /Water here/, 'what was read stays while it is read again');
    release();
    await settle();
    assert.match(agendaText(), /Water here/);
  },
);

const refusedRefresh = { todo: 'red: a refused Refresh keeps the work on screen (Stage 6zj)' };

test(
  'a Refresh of the full calendar that fails says so over the work it keeps, and one that reads takes the words away',
  refusedRefresh,
  async (t) => {
    await openTwoGardens(t);
    f().timelineLoad = async () => {
      throw Error('offline');
    };
    await click('Refresh calendar');
    await settle();
    assert.match(alerts(), /Could not connect/);
    assert.match(agendaText(), /Water here/, 'the work read before stays');
    delete f().timelineLoad;
    await click('Refresh calendar');
    await settle();
    assert.equal(alerts(), '');
  },
);

test("a read of the full calendar's work that the store makes on its own and that fails says nothing over it", async (t) => {
  await openTwoGardens(t);
  f().timelineLoad = async () => {
    throw Error('offline');
  };
  await act(async () =>
    queries()
      .refetchQueries({ queryKey: ['garden'], type: 'active' })
      .catch(() => {}),
  );
  await settle();
  assert.equal(alerts(), '');
  assert.match(agendaText(), /Water here/);
});

test('a chosen garden that is gone says so after a Refresh', async (t) => {
  await openTwoGardens(t);
  await chooseScope('selected');
  const [, chosen] = gardenChoices();
  await act(async () => chosen.click());
  await settle();
  f().gardens = [garden];
  await click('Refresh calendar');
  await settle();
  assert.match(alerts(), /A selected garden is no longer available\. Refresh your garden selection\./);
});
