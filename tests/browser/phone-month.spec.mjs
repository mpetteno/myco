/*
 * On a phone a day of a month is pressed with a finger, so it is at least 44 px wide in a window
 * of 360 px, the narrowest in which a month does not scroll sideways (MonthDays.tsx, and
 * `.phone-month-grid` in src/app/styles.css). jsdom lays nothing out, so only a browser holds it.
 */

import { createGarden, expect, signIn, test } from './support/garden.mjs';

// The narrowest phone the month is laid out for; the phone of the project is wider.
test.use({ viewport: { width: 360, height: 740 } });

test(
  'on a phone 360 px wide, every day of a month is at least 44 px wide and none is cut off',
  { tag: '@phone' },
  async ({ page, account }) => {
    await signIn(page, account);
    await createGarden(page, 'Smoke garden', { phone: true });
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: 'Calendar', exact: true }).click();
    const month = page.getByRole('region', { name: 'Month calendar' }).first();
    await expect(month).toBeVisible();
    // A day is named by its date and its work: "Dec 10, 2026, 0 activities".
    const days = month.getByRole('button', { name: /^[A-Z][a-z]{2} \d{1,2}, \d{4}, / });

    // How the days of the month shown lie in the window: how many, the narrowest, and the two sides they reach.
    const measured = () =>
      days.evaluateAll((buttons) => {
        const boxes = buttons.map((button) => button.getBoundingClientRect());
        return {
          count: boxes.length,
          narrowest: Math.min(...boxes.map((box) => box.width)),
          left: Math.min(...boxes.map((box) => box.left)),
          right: Math.max(...boxes.map((box) => box.right)),
          window: document.documentElement.clientWidth,
        };
      });
    const fits = async () => {
      const { count, narrowest, left, right, window } = await measured();
      // Whole weeks: four to six of them.
      expect(count % 7).toBe(0);
      expect(count).toBeGreaterThanOrEqual(28);
      expect(narrowest).toBeGreaterThanOrEqual(44);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(window);
    };

    await fits();
    // The next month has its weeks laid out anew, and may have one more or one less.
    await month.getByRole('button', { name: 'Next work month' }).click();
    await fits();
  },
);
