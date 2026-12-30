/*
 * The steps the smoke tests take through the app, each by the labels a person
 * reads. Each test signs in as its own new account (see local-stack.mjs).
 */

import { test as base, expect } from '@playwright/test';

import { computer } from '../../../playwright.config.mjs';
import { createAccount, deleteAccount } from './local-stack.mjs';

// What the browser refused because of the app's own Content-Security-Policy, on every page of a context.
function refusals(context) {
  const found = [];
  context.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) found.push(message.text());
  });
  return found;
}

// A new confirmed account, deleted with its gardens after the test.
// oxlint-disable-next-line no-empty-pattern -- Playwright reads the fixtures a test asks for from this pattern
async function throwaway({}, provide) {
  const account = await createAccount();
  await provide(account);
  await deleteAccount(account);
}

/**
 * A test with `account`, a new account of its own, and `friend`, another one. It fails when the app
 * does something its security headers forbid.
 */
export const test = base.extend({
  context: async ({ context }, provide) => {
    const refused = refusals(context);
    await provide(context);
    expect(refused).toEqual([]);
  },
  account: throwaway,
  friend: throwaway,
});

export { expect };

/** Today as the calendars name a day, such as "Dec 15, 2026". */
export const today = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export async function signIn(page, { email, password }) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeHidden();
}

/** Signs in on a computer next to the test's own browser, for work a phone cannot do. */
export async function onComputer(browser, baseURL, work) {
  const context = await browser.newContext({ ...computer, baseURL });
  const refused = refusals(context);
  try {
    await work(await context.newPage());
    expect(refused).toEqual([]);
  } finally {
    await context.close();
  }
}

/** Creates a garden from the empty list. A computer then shows its actual state, a phone its recap. */
export async function createGarden(page, name = 'Smoke garden', { phone = false } = {}) {
  await page.getByRole('button', { name: 'Create a garden' }).click();
  const form = page.getByRole('dialog', { name: 'Create garden' });
  await form.getByLabel('Garden name').fill(name);
  await form.getByLabel('Width (m)').fill('6');
  await form.getByLabel('Length (m)').fill('4');
  await form.getByLabel('Region').selectOption({ label: 'Lombardia' });
  await form.getByRole('button', { name: 'Create garden' }).click();
  if (phone) await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  else await expect(page.getByRole('button', { name: 'Open drafts' })).toBeVisible();
}

export async function newDraft(page, name = 'Spring') {
  await page.getByRole('button', { name: 'Open drafts' }).click();
  await page.getByRole('button', { name: 'New draft' }).click();
  await page.getByLabel('Draft name').fill(name);
  await page.getByRole('region', { name: 'Choose draft' }).getByRole('button', { name: 'New draft' }).click();
  await expect(page.getByRole('button', { name: 'Add bed' })).toBeVisible();
}

/** The drawing of the garden on screen, named by what it holds. */
export const gardenDrawing = (page) => page.getByRole('region', { name: /^(Recorded garden|Garden), \d+ cm wide/ });

export async function addBed(page, name = 'Herbs') {
  await page.getByRole('button', { name: 'Add bed' }).click();
  const form = page.getByRole('complementary', { name: 'Add bed' });
  await form.getByLabel('Name').fill(name);
  await form.getByLabel('Width (cm)').fill('120');
  await form.getByLabel('Length (cm)').fill('200');
  await form.getByRole('button', { name: 'Add bed', exact: true }).click();
  await expect(gardenDrawing(page)).toHaveAccessibleName(/1 bed\./);
}

/** Selects the garden's one bed on its drawing, as the arrow keys do. */
export async function selectBed(page) {
  await gardenDrawing(page).focus();
  await page.keyboard.press('ArrowRight');
}

/** The drawing of the bed on screen, named by what it holds. */
export const bedDrawing = (page, name = 'Herbs') =>
  page.getByRole('region', { name: new RegExp(`^Area preview for ${name}, `) });

/**
 * Plants the garden's one bed from its editor: a new area of rows over the whole bed, of the first
 * crop of the catalogue or of `crop`, planted in turns when asked. Leaving the editor saves it.
 */
export async function plantArea(page, { crop, inTurns = false } = {}) {
  await selectBed(page);
  await page.getByRole('button', { name: 'Edit bed' }).click();
  // Until the catalogue is read Add area adds nothing and says so: it is pressed again.
  await expect(async () => {
    await page.getByRole('button', { name: 'Add area' }).click();
    await expect(bedDrawing(page)).toHaveAccessibleName(/ 1 area, /, { timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  const fields = page.getByRole('complementary', { name: 'Areas' });
  if (crop) {
    await fields.getByRole('combobox', { name: 'Crop', exact: true }).fill(crop);
    const choices = fields.getByRole('listbox', { name: 'Crop' });
    await choices
      .getByRole('option')
      .filter({ has: page.getByText(crop, { exact: true }) })
      .click();
    await expect(choices).toBeHidden();
  }
  if (inTurns) {
    await fields.getByLabel('Plant in turns').check();
    await expect(fields.getByText(/^\d+ plants? in \d+ turns?: /)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Back to garden' }).click();
  await expect(gardenDrawing(page)).toBeVisible();
}

export async function openPlanner(page) {
  await page.getByRole('button', { name: 'Plan draft' }).click();
  await expect(page.getByRole('heading', { name: 'Plan draft' })).toBeVisible();
}

/** Dates a work of the draft, by default its layout work, today and schedules it. */
export async function scheduleToday(page, work = 'Layout work') {
  await page.getByRole('region', { name: 'Undated' }).getByRole('button', { name: work }).click();
  const card = page.getByRole('group', { name: work });
  await card.getByRole('button', { name: new RegExp(`^${today()}`) }).click();
  await card.getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: `“${work}” was scheduled.` })).toBeVisible();
}

/**
 * What the layout work of a bed with a planted area says to spread before its crops, once the plan
 * has read the advice: until then the work is not scheduled.
 */
export async function baseDressing(page) {
  await page.getByRole('region', { name: 'Undated' }).getByRole('button', { name: 'Layout work' }).click();
  const advice = page.getByRole('group', { name: 'Layout work' }).getByRole('region', { name: 'Base dressing' });
  await expect(advice.getByRole('heading', { name: 'To spread' })).toBeVisible();
  return advice;
}

// Confirms the work in the dialog that records it as done.
async function confirmDone(page) {
  const dialog = page.getByRole('dialog', { name: 'Record done' });
  await dialog.getByLabel('I confirm this work is done').check();
  await dialog.getByRole('button', { name: 'Record done' }).click();
}

/**
 * Records the scheduled work of a place, by default the bed's layout work, as done today, with
 * `photo` when a file is given.
 */
export async function recordDone(page, { place = 'Herbs', work = 'Layout work', photo } = {}) {
  await page.getByRole('group', { name: place }).getByRole('button', { name: 'Record done' }).click();
  if (photo) {
    const dialog = page.getByRole('dialog', { name: 'Record done' });
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Choose photo' }).click();
    await (await chooser).setFiles(photo);
    await expect(dialog.getByRole('img', { name: `Photo of ${work}` })).toBeVisible();
  }
  await confirmDone(page);
  await expect(page.getByRole('status').filter({ hasText: `“${work}” was recorded.` })).toBeVisible();
}

/**
 * Records as done today, from the open plan, the layout work of a bed with a planted area and then
 * the transplant of that area: all its plants, or those of its turn `turn`.
 */
export async function recordPlanting(page, { place = 'Herbs', turn } = {}) {
  await baseDressing(page);
  await scheduleToday(page);
  await recordDone(page, { place });
  const bed = page.getByRole('group', { name: place });
  // The card of the transplant is closed: the title on its line opens it.
  await bed
    .getByText(/^Transplant · /)
    .filter({ visible: true })
    .click();
  if (turn) await bed.getByRole('button', { name: `Record turn ${turn}`, exact: true }).click();
  else {
    await bed.getByRole('button', { name: 'Today', exact: true }).click();
    await bed.getByRole('button', { name: 'Record done' }).click();
  }
  await confirmDone(page);
  await expect(page.getByRole('status').filter({ hasText: /“Transplant · .+” was recorded\./ })).toBeVisible();
}

export async function showActualState(page) {
  await page.getByRole('combobox', { name: 'Garden state' }).selectOption({ label: 'Actual state' });
}

/** Opens the garden's one bed as it was last recorded, from the actual state. */
export async function inspectRecordedBed(page) {
  await showActualState(page);
  await expect(gardenDrawing(page)).toHaveAccessibleName(/^Recorded garden, .* 1 bed\./);
  await selectBed(page);
  await page.getByRole('button', { name: 'Inspect bed' }).click();
}
