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

/** Records the scheduled work of a place, by default the bed's layout work, as done today. */
export async function recordDone(page, { place = 'Herbs', work = 'Layout work' } = {}) {
  await page.getByRole('group', { name: place }).getByRole('button', { name: 'Record done' }).click();
  const dialog = page.getByRole('dialog', { name: 'Record done' });
  await dialog.getByLabel('I confirm this work is done').check();
  await dialog.getByRole('button', { name: 'Record done' }).click();
  await expect(page.getByRole('status').filter({ hasText: `“${work}” was recorded.` })).toBeVisible();
}

export async function showActualState(page) {
  await page.getByRole('combobox', { name: 'Garden state' }).selectOption({ label: 'Actual state' });
}
