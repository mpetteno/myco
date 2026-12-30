import { readFile } from 'node:fs/promises';

import {
  addBed,
  baseDressing,
  bedDrawing,
  createGarden,
  expect,
  gardenDrawing,
  inspectRecordedBed,
  newDraft,
  onComputer,
  openPlanner,
  plantArea,
  recordDone,
  recordPlanting,
  scheduleToday,
  selectBed,
  showActualState,
  signIn,
  test,
  today,
} from './support/garden.mjs';

// One red pixel.
const photo = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64',
);

test('a new account signs in to an empty list of gardens', { tag: '@phone' }, async ({ page, account }) => {
  await signIn(page, account);
  await expect(page.getByRole('heading', { name: 'Your gardens' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create a garden' })).toBeVisible();
});

test('every address of the app is served with its security headers', async ({ request }) => {
  for (const address of ['/', '/g/any-garden']) {
    const headers = (await request.get(address)).headers();
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['x-content-type-options']).toBe('nosniff');
  }
});

test('a photo of a note is shown again after a reload', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await page.getByRole('button', { name: 'Add note' }).first().click();
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill('First tomato');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose photo' }).click();
  await (await chooser).setFiles({ name: 'tomato.png', mimeType: 'image/png', buffer: photo });
  const shown = page.getByRole('img', { name: 'Photo attached to note' });
  await expect(shown).toBeVisible();
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByRole('heading', { name: 'Add note' })).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Notes' }).first().click();
  await expect(shown).toHaveJSProperty('complete', true);
  await expect(shown).not.toHaveJSProperty('naturalWidth', 0);
});

test('a garden exported by one person is imported by another, with its drafts and photos', async ({
  page,
  browser,
  baseURL,
  account,
  friend,
}) => {
  await signIn(page, account);
  await createGarden(page, 'Moving garden');
  await page.getByRole('button', { name: 'Add note' }).first().click();
  await page.getByRole('textbox', { name: 'Note', exact: true }).fill('First tomato');
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose photo' }).click();
  await (await chooser).setFiles({ name: 'tomato.png', mimeType: 'image/png', buffer: photo });
  await page.getByRole('button', { name: 'Save note' }).click();
  await expect(page.getByRole('heading', { name: 'Add note' })).toBeHidden();
  await page.getByRole('button', { name: 'Back to garden' }).click();
  await newDraft(page);
  await addBed(page);
  await page.getByRole('button', { name: 'Garden settings' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export garden' }).click();
  const file = await (await download).path();

  await onComputer(browser, baseURL, async (computer) => {
    await signIn(computer, friend);
    const files = computer.waitForEvent('filechooser');
    await computer.getByRole('button', { name: 'Import a garden' }).click();
    await (await files).setFiles({ name: 'garden.json', mimeType: 'application/json', buffer: await readFile(file) });
    const question = computer.getByRole('alertdialog', { name: 'Import this garden?' });
    await expect(question).toContainText('1 draft, 0 records, 0 activities, 1 note, 1 photo');
    await question.getByRole('button', { name: 'Import garden' }).click();
    await expect(computer.getByRole('button', { name: /Current garden: Moving garden/ })).toBeVisible();
    await computer.getByRole('button', { name: 'Notes' }).first().click();
    await expect(computer.getByText('First tomato')).toBeVisible();
    const shown = computer.getByRole('img', { name: 'Photo attached to note' });
    await expect(shown).toHaveJSProperty('complete', true);
    await expect(shown).not.toHaveJSProperty('naturalWidth', 0);
  });
});

test('a new garden opens on its actual state, with nothing recorded', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await expect(page.getByRole('button', { name: /Current garden: Smoke garden/ })).toBeVisible();
  await expect(page.getByText('No completed garden state has been recorded on or before this date.')).toBeVisible();
});

test('a bed drawn in a draft is still there after a reload', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await page.reload();
  await expect(gardenDrawing(page)).toHaveAccessibleName(/1 bed\./);
});

test("a draft's address opens the draft after a reload, and in a new tab", async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await expect(page).toHaveURL(/\/g\/[^/]+\/drafts\/[^/]+$/);
  const address = page.url();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add bed' })).toBeVisible();
  await expect(page).toHaveURL(address);
  // A new tab has nothing remembered: the address alone says which draft to open.
  const tab = await page.context().newPage();
  await tab.goto(address);
  await expect(tab.getByRole('button', { name: 'Add bed' })).toBeVisible();
  await tab.close();
});

test("a draft's layout work is scheduled on the chosen day", async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await openPlanner(page);
  await scheduleToday(page);
  await expect(
    page
      .getByRole('region', { name: 'Month calendar' })
      .first()
      .getByRole('button', { name: new RegExp(`^${today()}, 1 activity`) }),
  ).toBeVisible();
});

test("a long activity title wraps inside the draft calendar's day", async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await openPlanner(page);
  const title = 'Layout work for the long north bed beside the hedge, with its paths, edging and the new gate';
  await page.getByRole('region', { name: 'Undated' }).getByRole('button', { name: 'Layout work' }).click();
  const card = page.getByRole('group', { name: 'Layout work' });
  await card.getByText('Title, notes and instructions').click();
  await card.getByLabel('Title').fill(title);
  await card.getByRole('button', { name: new RegExp(`^${today()}`) }).click();
  await page.getByRole('group', { name: title }).getByRole('button', { name: 'Schedule', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: `“${title}” was scheduled.` })).toBeVisible();

  const link = page.getByRole('region', { name: 'Draft calendar' }).getByRole('button', { name: title, exact: true });
  // Where the title sits in its day: inside it, on more than one line, its text in line with the place under it.
  const sides = await link.evaluate((button) => {
    const own = button.getBoundingClientRect(),
      day = button.closest('li').getBoundingClientRect(),
      place = document.getElementById(button.getAttribute('aria-describedby')).getBoundingClientRect(),
      text = document.createRange();
    text.selectNodeContents(button);
    return {
      inside: own.right <= day.right,
      lines: Math.round(own.height / parseFloat(getComputedStyle(button).lineHeight)) > 1,
      inLine: Math.round(text.getBoundingClientRect().left) === Math.round(place.left),
    };
  });
  expect(sides).toEqual({ inside: true, lines: true, inLine: true });
});

test('recorded layout work puts the bed in the actual state', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await openPlanner(page);
  await scheduleToday(page);
  await recordDone(page);
  await page.reload();
  await showActualState(page);
  await expect(gardenDrawing(page)).toHaveAccessibleName(/^Recorded garden, .* 1 bed\./);
});

test('a composter placed in a draft is in the actual state once its work is recorded', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await page.getByRole('button', { name: 'Add composter' }).click();
  const form = page.getByRole('complementary', { name: 'Add composter' });
  await form.getByLabel('Name').fill('Rear bin');
  await form.getByLabel(/^Side length/).fill('100');
  await form.getByRole('button', { name: 'Add composter', exact: true }).click();
  await expect(gardenDrawing(page)).toHaveAccessibleName(/Composters: 1\./);
  await openPlanner(page);
  await scheduleToday(page, 'Add composter · Rear bin');
  await recordDone(page, { place: 'Whole garden', work: 'Add composter · Rear bin' });
  await page.getByRole('button', { name: 'Back to draft' }).click();
  await showActualState(page);
  await expect(gardenDrawing(page)).toHaveAccessibleName(/Composters: 1\./);
  await expect(page.getByRole('button', { name: 'Add composter' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add note' }).first()).toBeVisible();
});

test('the actual state shows recorded work without a reload', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await openPlanner(page);
  await scheduleToday(page);
  await recordDone(page);
  await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
  await showActualState(page);
  await expect(gardenDrawing(page)).toHaveAccessibleName(/^Recorded garden, .* 1 bed\./, { timeout: 5000 });
});

test('a bed renamed in the actual state has its new name in its draft too', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await openPlanner(page);
  await scheduleToday(page);
  await recordDone(page);
  await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
  await showActualState(page);
  const openBed = async (open) => {
    await gardenDrawing(page).focus();
    await page.keyboard.press('ArrowRight');
    await page.getByRole('button', { name: open }).click();
  };
  await openBed('Inspect bed');
  await page.getByRole('button', { name: 'Rename bed' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Salad bed');
  await page.getByRole('button', { name: 'Save name' }).click();
  const renamed = page.getByRole('heading', { name: 'Salad bed', level: 1 });
  await expect(renamed).toBeVisible();
  await page.reload();
  await page.getByRole('combobox', { name: 'Garden state' }).selectOption({ label: 'Drafts' });
  await page.getByRole('button', { name: 'Go to draft' }).click();
  await openBed('Edit bed');
  await expect(renamed).toBeVisible();
});

test('a bed renamed on the map of its draft has its new name in the actual state too', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  const rename = async (name) => {
    await page.getByRole('button', { name: 'Rename bed' }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename bed' });
    await dialog.getByLabel('Name').fill(name);
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect(dialog).toBeHidden();
  };
  await rename('Tomato bed');
  await openPlanner(page);
  await scheduleToday(page);
  await recordDone(page, { place: 'Tomato bed' });
  await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
  await rename('Salad bed');
  await page.getByRole('button', { name: 'Edit bed' }).click();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Bean bed');
  await page.getByRole('button', { name: 'Save bed' }).click();
  await expect(page.getByRole('heading', { name: 'Bean bed', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Back to garden' }).click();
  await showActualState(page);
  await gardenDrawing(page).focus();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Inspect bed' }).click();
  await expect(page.getByRole('heading', { name: 'Bean bed', level: 1 })).toBeVisible();
});

test('a photo of work recorded as done is shown again after a reload', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await openPlanner(page);
  await scheduleToday(page);
  await recordDone(page, { photo: { name: 'bed.png', mimeType: 'image/png', buffer: photo } });
  await page.reload();
  await showActualState(page);
  await page.getByRole('navigation', { name: 'Garden tools' }).getByRole('button', { name: 'Calendar' }).click();
  const day = page.getByRole('complementary', { name: 'Calendar' });
  // A photo of the list is read once it is near the screen: the button under it is brought there.
  await day.getByRole('button', { name: 'Edit photos of Layout work' }).scrollIntoViewIfNeeded();
  const shown = day.getByRole('img', { name: 'Photo of Layout work' });
  await expect(shown).toHaveJSProperty('complete', true);
  await expect(shown).not.toHaveJSProperty('naturalWidth', 0);
});

test('an area planted in turns in a draft is said to be in turns in the actual state, once its first turn is recorded', async ({
  page,
  account,
}) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await plantArea(page, { inTurns: true });
  await openPlanner(page);
  await recordPlanting(page, { turn: 1 });
  await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
  await inspectRecordedBed(page);
  const turns = page.getByRole('complementary', { name: 'Bed summary' }).getByRole('region', { name: 'Turns' });
  await expect(turns).toContainText(/Planted in \d+ turns/);
});

// Needs a catalogue where Tomato follows a care that counts its days from the planting:
// db/sample-catalogue.json is one.
test('a crop that follows a care has its care to come said on its area in the actual state, once its planting is recorded', async ({
  page,
  account,
}) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await plantArea(page, { crop: 'Tomato' });
  await openPlanner(page);
  await recordPlanting(page);
  await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
  await inspectRecordedBed(page);
  await expect(bedDrawing(page)).toHaveAccessibleName(/ 1 area, /);
  await bedDrawing(page).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  const care = page.getByRole('complementary', { name: 'Area details' }).getByRole('region', { name: 'Care to do' });
  // Planted today, no care is due yet: the area says each with the day it comes.
  await expect(
    care
      .getByRole('article')
      .filter({ hasText: /Next: / })
      .first(),
  ).toBeVisible();
});

test('recorded layout work undone from the plan takes its bed out of the actual state', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await openPlanner(page);
  await scheduleToday(page);
  await recordDone(page);
  await page.getByRole('button', { name: 'Undo activity · Layout work' }).click();
  await page.getByRole('alertdialog', { name: 'Undo activity' }).getByRole('button', { name: 'Undo activity' }).click();
  await expect(page.getByRole('status').filter({ hasText: '“Layout work” was undone' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
  await showActualState(page);
  await expect(page.getByText('No completed garden state has been recorded on or before this date.')).toBeVisible();
});

test('the layout work of a bed with a planted area says what to spread before its crop', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await plantArea(page);
  await openPlanner(page);
  const advice = await baseDressing(page);
  const area = advice.getByRole('group', { name: /^area 1 · /i });
  await expect(area.getByRole('button', { name: /^Suggested mix/, pressed: true })).toBeVisible();
});

test('plants recorded in a bed and taken out in a draft are a work of the plan', async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await plantArea(page);
  await openPlanner(page);
  await recordPlanting(page);
  await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
  await selectBed(page);
  await page.getByRole('button', { name: 'Edit bed' }).click();
  const tool = page.getByRole('button', { name: 'Remove the plants', exact: true });
  await tool.click();
  const clearing = page.getByRole('complementary', { name: 'Remove the plants' });
  await clearing.getByLabel('All areas').check();
  await clearing.getByRole('button', { name: 'Remove the plants from 1 area' }).click();
  // With no plants left in the bed, the tool has nothing to take away.
  await expect(tool).toBeDisabled();
  await page.getByRole('button', { name: 'Back to garden' }).click();
  await expect(gardenDrawing(page)).toBeVisible();
  await openPlanner(page);
  await expect(
    page.getByRole('region', { name: 'Draft calendar' }).getByRole('button', { name: /^Remove the plants · / }),
  ).toBeVisible();
});

test('the question mark lists the keyboard shortcuts, and closing the list gives the drawing its focus back', async ({
  page,
  account,
}) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await gardenDrawing(page).focus();
  await page.keyboard.press('?');
  const list = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(list.getByText('Move the selected bed by 5 cm')).toBeVisible();
  await expect(list.getByText('Shift + arrow keys')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await expect(gardenDrawing(page)).toBeFocused();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
  await expect(list).toBeVisible();
});

test("today's work, from the menu, opens work scheduled for today over the calendar", async ({ page, account }) => {
  await signIn(page, account);
  await createGarden(page);
  await newDraft(page);
  await addBed(page);
  await openPlanner(page);
  await scheduleToday(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Today’s work' }).click();
  const work = page.getByRole('dialog', { name: 'Today’s work' });
  await expect(work.getByRole('heading', { name: 'Today', exact: true })).toBeVisible();
  await work.getByRole('button', { name: /^Layout work/ }).click();
  await expect(work).toBeHidden();
  await expect(page.getByRole('button', { name: 'Back to activities calendar' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record done' })).toBeVisible();
});

test(
  'on a phone, a new garden opens on its recap, with nothing recorded',
  { tag: '@phone' },
  async ({ page, account }) => {
    await signIn(page, account);
    await createGarden(page, 'Smoke garden', { phone: true });
    await expect(page.getByText('No garden layout has been recorded yet.')).toBeVisible();
  },
);

test(
  'on a phone, a bed recorded on a computer is in the recap',
  { tag: '@phone' },
  async ({ page, browser, baseURL, account }) => {
    await onComputer(browser, baseURL, async (computer) => {
      await signIn(computer, account);
      await createGarden(computer);
      await newDraft(computer);
      await addBed(computer);
      await openPlanner(computer);
      await scheduleToday(computer);
      await recordDone(computer);
    });
    await signIn(page, account);
    await expect(page.getByRole('heading', { name: 'Beds', level: 2 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Herbs', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Layout work .* · Herbs$/ })).toBeVisible();
  },
);

test("a link is underlined and as wide as its text, and the open page's is filled and bold", async ({
  page,
  account,
}) => {
  await signIn(page, account);
  await expect(page.getByRole('heading', { name: 'Your gardens' })).toBeVisible();
  await page.goto('/catalogue');
  const sections = page.getByRole('navigation', { name: 'Catalogue sections' });
  const open = sections.locator('button[aria-current="page"]');
  const closed = sections.locator('button:not([aria-current])');
  await expect(open).toHaveCount(1);

  // What a person sees of a link: its line, its weight, its fill, and how far it reaches past its text.
  const look = (link) =>
    link.evaluate((button) => {
      const style = getComputedStyle(button),
        box = button.getBoundingClientRect(),
        text = document.createRange();
      text.selectNodeContents(button);
      return {
        underlined: style.textDecorationLine === 'underline',
        bold: Number(style.fontWeight) >= 600,
        filled: style.backgroundColor !== 'rgba(0, 0, 0, 0)',
        tall: box.height >= 44,
        aroundText: Math.round(box.width - text.getBoundingClientRect().width),
      };
    });
  // 8 px of padding on each side of the text, and no wider.
  const link = { underlined: true, bold: false, filled: false, tall: true, aroundText: 16 };
  const openPage = { underlined: false, bold: true, filled: true, tall: true, aroundText: 16 };
  expect(await look(closed.first())).toEqual(link);
  expect(await look(open)).toEqual(openPage);

  const next = await closed.first().textContent();
  await closed.first().click();
  await expect(open).toHaveText(next);
  expect(await look(open)).toEqual(openPage);
  expect(await look(closed.first())).toEqual(link);
});
