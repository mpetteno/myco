/*
 * What an import does to the other catalogue sections: a section seen before the import
 * shows the imported catalogue when it is opened again.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fakeSupabase } from '../../support/supabase-client.mjs';
import { act, CataloguePage, click, fixture, open, showCatalogueSection } from '../../support/ui/catalogue.mjs';

const exported = {
  format: 'myco-catalogue',
  formatVersion: 3,
  exportedAt: '2026-12-13T09:30:00.000Z',
  schemaVersion: '202612130082',
  tables: { seed_mixtures: [{ id: 'imported', name: 'Imported mix' }] },
};

// The database's import: it replaces the mixtures the stand-ins hand out.
function importingDatabase(data) {
  fakeSupabase(({ url }) => {
    const name = url.pathname.replace('/rest/v1/rpc/', '');
    if (name === 'catalogue_import_enabled') return { data: true };
    assert.equal(name, 'import_catalogue');
    data.seedMixtures = [{ id: 'imported', name: 'Imported mix', notes: '', version: 1, components: [] }];
    return { data: { tables: { seed_mixtures: 1 }, ignoredColumns: {}, missingTables: [] } };
  });
}

async function importFile() {
  await click('Data');
  await click('Export and import');
  const input = document.querySelector('section[aria-label="Export and import"] input[type=file]');
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [{ name: 'myco-catalogue.json', text: async () => JSON.stringify(exported) }],
  });
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
  await click('Replace catalogue');
}

test('a section seen before an import shows the imported entries when opened again', async () => {
  const data = fixture();
  importingDatabase(data);
  await open(CataloguePage, { userId: 'admin', onBack() {} }, data);
  await showCatalogueSection('seed_mixtures');
  await importFile();
  await showCatalogueSection('seed_mixtures');
  const shown = document.querySelector('section[aria-label="Seed mixtures"]').textContent;
  assert.match(shown, /Imported mix/);
  assert.doesNotMatch(shown, /Cover mix/);
});
