/*
 * The full work calendar of the workspace's tests over two gardens: their planned work, the
 * agenda's words, the calendar's alerts, and the steps that open it and choose its gardens.
 */

import { act, button, change, click, garden, open, visible } from './workspace.mjs';

export const other = { ...garden, id: 'other-garden', name: 'Other garden' };

/** A planned activity of `gardenId` in this garden's first bed. */
export const activity = (id, gardenId, title) => ({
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

export const agendaText = () => visible('section[aria-label="Activities agenda"]')[0]?.textContent ?? '';

/** The agenda's entry whose text matches `pattern`. */
export const agendaEntry = (pattern) =>
  visible('section[aria-label="Activities agenda"] li').find((item) => pattern.test(item.textContent));

export const alerts = () =>
  visible('[data-workspace-screen="calendar"] [role="alert"]')
    .map((item) => item.textContent)
    .join(' | ');

export const settle = async () => {
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
};

/** Waits, a turn at a time, until `done` holds. */
export async function until(done) {
  for (let turn = 0; turn < 30 && !done(); turn++) await act(() => new Promise((resolve) => setTimeout(resolve, 1)));
}

export async function openCalendar() {
  await click('App menu');
  await click('Calendar');
  await settle();
}

/** This garden's workspace with one planned activity in each of two gardens, on the full calendar. */
export async function openTwoGardens(t, values = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-20T12:00:00Z') });
  await open({
    garden,
    gardens: [garden, other],
    activities: [activity('here', garden.id, 'Water here'), activity('there', other.id, 'Water there')],
    ...values,
  });
  await openCalendar();
}

export async function chooseScope(value) {
  if (!visible('#work-gardens').length) await click('Filters');
  await change(visible('#work-gardens')[0], value);
  await settle();
}

export const gardenChoices = () =>
  visible('fieldset')
    .find((fieldset) => fieldset.querySelector('legend')?.textContent === 'Choose gardens')
    .querySelectorAll('input[type="checkbox"]');

/** Chooses the garden named `name` in the garden list, opened from the garden named `current`. */
export async function pickGarden(current, name) {
  await click(`Choose garden. Current garden: ${current}.`);
  await settle();
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith(name));
  if (!row) throw new Error(`No garden "${name}" in the list`);
  await act(async () => row.click());
  await until(() => !!button(`Choose garden. Current garden: ${name}.`));
}
