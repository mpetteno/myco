/*
 * The sowing advice opened from a crop of the draft's seedbed: no region, still
 * loading, a failed load with Retry, and whether a day is in the sowing season.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { snapshot } from '../../support/fixtures/planting.mjs';
import { act, change, click, draft, editDraft, garden, open } from '../../support/ui/workspace.mjs';

const leek = { ...snapshot, id: 'leek', name: 'Leek' };
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };

// A draft whose seedbed holds four leek seeds sown by hand.
const sowingDraft = () => {
  const value = draft();
  value.document = { ...value.document, seedbed: { links: [], manual: [{ crop: leek, seeds: 4 }] } };
  return value;
};

// A catalogue whose regional calendar sows leeks in the seedbed in February and March.
const references = {
  plant_guidance: [],
  plant_depths: [],
  calendar_profiles: [{ id: 'profile', name: 'North' }],
  calendar_coverage: [{ country_code: 'IT', region_code: 'IT-25', calendar_profile_id: 'profile' }],
  plant_calendar_entries: [
    {
      id: 'sow-leek',
      calendar_profile_id: 'profile',
      crop_id: 'leek',
      cultivar_id: null,
      activity: 'seedbed_sowing',
      planting_method: null,
      notes: '',
    },
  ],
  rotation_rules: [],
  care_rules: [],
  mulch_categories: [],
  calendar_windows: [{ id: 'window', calendar_entry_id: 'sow-leek', start_month: 2, end_month: 3 }],
};

async function openAdvice(options = {}) {
  await open({ drafts: [sowingDraft()], garden: { ...garden, location }, ...options });
  await editDraft();
  await click('Plan draft');
  await click('Seedbed planning');
  const button = [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Suggestions');
  assert.ok(button, 'the crop offers its sowing advice');
  await act(async () => button.click());
  return document.querySelector('section[aria-label="Seedbed sowing advice"]');
}

test('a garden with no region asks for one before it gives sowing advice', async () => {
  const advice = await openAdvice({ garden, references });
  assert.match(advice.textContent, /Set the garden region in Garden settings/);
});

test('while the catalogue loads the sowing advice says so', async () => {
  const advice = await openAdvice({ referenceLoad: () => new Promise(() => {}) });
  assert.equal(advice.querySelector('[role="status"]').textContent, 'Loading suggestions…');
});

test('a failed load of the sowing advice offers to try again, and the retry shows it', async () => {
  let fail = true;
  const advice = await openAdvice({
    referenceLoad: async () => {
      if (fail) throw new Error('offline');
      return references;
    },
  });
  assert.equal(advice.querySelector('[role="alert"]').textContent, 'Could not load sowing advice.');
  fail = false;
  const retry = [...advice.querySelectorAll('button')].find((item) => item.textContent === 'Retry suggestions');
  await act(async () => retry.click());
  assert.ok(advice.querySelector('#seedbed-advice-date'), 'the advice for a day shows');
});

test('a day in the regional seedbed window is in season', async () => {
  const advice = await openAdvice({ references });
  await change(advice.querySelector('#seedbed-advice-date'), '2027-02-10');
  assert.match(advice.textContent, /Seedbed sowing is in season\./);
});

test('a day outside the regional seedbed window says so', async () => {
  const advice = await openAdvice({ references });
  await change(advice.querySelector('#seedbed-advice-date'), '2027-06-10');
  assert.match(advice.textContent, /This date is outside the regional seedbed sowing window/);
});

test('a day typed in two steps keeps what is typed until it is whole', async () => {
  const advice = await openAdvice({ references });
  const field = advice.querySelector('#seedbed-advice-date');
  await change(field, '2027-02-10');
  // While a part of the day is emptied the control reports no day: the old one must not come back.
  await change(field, '');
  assert.equal(field.value, '');
  assert.match(advice.textContent, /Seedbed sowing is in season\./, 'the day in force stays');
  await change(field, '2027-06-10');
  assert.equal(field.value, '2027-06-10');
  assert.match(advice.textContent, /This date is outside the regional seedbed sowing window/);
});
