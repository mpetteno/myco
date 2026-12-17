/*
 * A new garden needs a region with a planting calendar, and the calendars come with the catalogue
 * import. With none, nothing opens the form for a new garden: where a way to create one would
 * be, the screen says why and what can be done. A catalogue administrator imports the catalogue
 * there, anyone else is told to ask one. The import goes through the real transfer repository
 * behind a fake Supabase client.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';
import { act, button, click, emulatePhone, f, open, openShell } from '../../support/ui/workspace.mjs';

const allRegions = [
  'IT-21',
  'IT-23',
  'IT-25',
  'IT-32',
  'IT-34',
  'IT-36',
  'IT-42',
  'IT-45',
  'IT-52',
  'IT-55',
  'IT-57',
  'IT-62',
];

const exported = {
  format: 'myco-catalogue',
  formatVersion: 3,
  exportedAt: '2026-12-13T09:30:00.000Z',
  schemaVersion: '202612130082',
  tables: { calendar_profiles: [{ id: 'profile-a', name: 'Central and northern Italy' }] },
};

const red = (what) => ({ todo: `red: ${what} (Stage 6)` });

const rpc = (request) => request.url.pathname.replace('/rest/v1/rpc/', '');
const sheet = () => document.querySelector('dialog[open]');
const administrator = { catalogue: { families: [], plants: [], rules: [], isAdmin: true } };

const text = () => document.getElementById('root').textContent;
const noCalendar = /No region has a planting calendar yet, so no garden can be created\./;

// Opens the workspace of a person with no garden, where no region has a planting calendar.
async function openEmpty(options = {}) {
  await openShell({ gardens: [], uncoveredRegions: allRegions, ...options });
  await act(tick);
}

async function upload(data) {
  const input = document.querySelector('input[type=file]');
  assert.ok(input, 'file input');
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [{ name: 'myco-catalogue.json', text: async () => JSON.stringify(data) }],
  });
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
}

test(
  'without a planting calendar, nothing offers a new garden and a person who does not administer the catalogue is told to ask one',
  red('no create button'),
  async () => {
    const { requests } = fakeSupabase(() => ({ data: null }));
    await openEmpty();
    assert.match(text(), noCalendar);
    assert.match(text(), /Ask a catalogue administrator to import the catalogue\./);
    assert.equal(button('Create a garden'), undefined);
    assert.equal(sheet(), null);
    assert.ok(button('Refresh gardens'), 'gardens shared with the person can still be looked for');
    assert.deepEqual(requests.map(rpc), [], 'whether import is accepted is not asked');
  },
);

test('without a planting calendar, the list of gardens offers no new garden', red('no create button'), async () => {
  fakeSupabase(() => ({ data: null }));
  await open({ uncoveredRegions: allRegions });
  await click('Choose garden. Current garden: Garden.');
  await act(tick);
  assert.equal(button('Create another garden'), undefined);
  assert.match(sheet().textContent, noCalendar);
  assert.match(sheet().textContent, /Ask a catalogue administrator to import the catalogue\./);
});

test(
  'on a phone without any garden or planting calendar, the list of gardens does not open on the form',
  red('no create form'),
  async () => {
    const restore = emulatePhone();
    try {
      fakeSupabase(() => ({ data: null }));
      await openEmpty();
      await click('Back to gardens');
      await act(tick);
      assert.equal(sheet().querySelector('h2').textContent, 'Your gardens');
      assert.equal(sheet().querySelector('[id$="new-garden-name"]'), null);
      assert.match(sheet().textContent, noCalendar);
    } finally {
      restore();
    }
  },
);

test(
  'a catalogue administrator imports the catalogue from the empty screen, and can then create a garden',
  red('import from the empty screen'),
  async () => {
    const { requests } = fakeSupabase((request) => {
      if (rpc(request) === 'catalogue_import_enabled') return { data: true };
      assert.equal(rpc(request), 'import_catalogue');
      f().uncoveredRegions = [];
      return { data: { tables: { calendar_profiles: 1 }, ignoredColumns: {}, missingTables: [] } };
    });
    await openEmpty(administrator);
    assert.match(text(), noCalendar);
    assert.match(text(), /Import the catalogue to add the planting calendars\./);
    assert.equal(button('Create a garden'), undefined);
    await upload(exported);
    await click('Replace catalogue');
    await act(tick);
    assert.doesNotMatch(text(), noCalendar);
    await click('Create a garden');
    assert.equal(sheet().querySelector('h2').textContent, 'Create garden');
    const region = sheet().querySelector('[id$="garden-location-region"]');
    assert.deepEqual([...region.options].map((option) => option.value).filter(Boolean), allRegions);
    assert.deepEqual(requests.map(rpc), ['catalogue_import_enabled', 'import_catalogue']);
  },
);

test(
  'where import is turned off, a catalogue administrator is told so and offered no file to import',
  red('import turned off'),
  async () => {
    fakeSupabase(() => ({ data: false }));
    await openEmpty(administrator);
    assert.match(text(), noCalendar);
    assert.match(text(), /Import is turned off in this environment\./);
    assert.equal(button('Choose export file'), undefined);
    assert.equal(document.querySelector('input[type=file]'), null);
    assert.equal(button('Create a garden'), undefined);
  },
);
