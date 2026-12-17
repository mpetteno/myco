/*
 * A new garden needs a region with a planting calendar, and the calendars come with the catalogue
 * import. With none, the form for a new garden says why and what can be done: a catalogue
 * administrator imports the catalogue there, anyone else is told to ask one. The import goes
 * through the real transfer repository behind a fake Supabase client.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';
import { act, button, click, f, open } from '../../support/ui/workspace.mjs';

const red = (what) => ({ todo: `red: ${what} (Stage 6)` });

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

const rpc = (request) => request.url.pathname.replace('/rest/v1/rpc/', '');
const sheet = () => document.querySelector('dialog[open]');
const administrator = { catalogue: { families: [], plants: [], rules: [], isAdmin: true } };

// Opens the form for a new garden where no region has a planting calendar.
async function openForm(options = {}) {
  await open({ uncoveredRegions: allRegions, ...options });
  await click('Choose garden. Current garden: Garden.');
  await click('Create another garden');
  await act(tick);
}

async function upload(data) {
  const input = sheet().querySelector('input[type=file]');
  assert.ok(input, 'file input');
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [{ name: 'myco-catalogue.json', text: async () => JSON.stringify(data) }],
  });
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
}

test(
  'without a planting calendar, a person who does not administer the catalogue is told to ask one',
  red('no calendar notice'),
  async () => {
    const { requests } = fakeSupabase(() => ({ data: null }));
    await openForm();
    assert.match(sheet().textContent, /No region has a planting calendar yet, so no garden can be created\./);
    assert.match(sheet().textContent, /Ask a catalogue administrator to import the catalogue\./);
    assert.equal(sheet().querySelector('[id$="new-garden-name"]'), null);
    assert.equal(button('Create garden'), undefined);
    assert.equal(button('Choose export file'), undefined);
    assert.deepEqual(requests.map(rpc), [], 'whether import is accepted is not asked');
  },
);

test(
  'a catalogue administrator imports the catalogue from the form, and then the regions are offered',
  red('import from the form'),
  async () => {
    const { requests } = fakeSupabase((request) => {
      if (rpc(request) === 'catalogue_import_enabled') return { data: true };
      assert.equal(rpc(request), 'import_catalogue');
      f().uncoveredRegions = [];
      return { data: { tables: { calendar_profiles: 1 }, ignoredColumns: {}, missingTables: [] } };
    });
    await openForm(administrator);
    assert.match(sheet().textContent, /No region has a planting calendar yet, so no garden can be created\./);
    assert.match(sheet().textContent, /Import the catalogue to add the planting calendars\./);
    await upload(exported);
    await click('Replace catalogue');
    await act(tick);
    const region = sheet().querySelector('[id$="garden-location-region"]');
    assert.ok(region, 'the form for a new garden');
    assert.deepEqual([...region.options].map((option) => option.value).filter(Boolean), allRegions);
    assert.ok(button('Create garden'));
    assert.deepEqual(requests.map(rpc), ['catalogue_import_enabled', 'import_catalogue']);
  },
);

test(
  'where import is turned off, a catalogue administrator is told so and offered no file to import',
  red('import turned off'),
  async () => {
    fakeSupabase(() => ({ data: false }));
    await openForm(administrator);
    assert.match(sheet().textContent, /No region has a planting calendar yet, so no garden can be created\./);
    assert.match(sheet().textContent, /Import is turned off in this environment\./);
    assert.equal(button('Choose export file'), undefined);
    assert.equal(sheet().querySelector('input[type=file]'), null);
  },
);
