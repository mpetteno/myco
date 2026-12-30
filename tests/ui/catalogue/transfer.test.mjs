import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, createRoot, root, setRoot } from '../../support/ui/dom.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

const m = await loadModule('tests/ui/catalogue/transfer-modules.ts', 'transfer', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  supabaseClient: 'globalThis.__transferClient',
});

const { createObjectURL, revokeObjectURL } = URL;
let fixture;

afterEach(async () => {
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
});

after(cleanupModules);

const catalogue = {
  format: 'myco-catalogue',
  formatVersion: 1,
  exportedAt: '2026-12-13T09:30:00.000Z',
  schemaVersion: '202612130082',
  tables: {
    plant_families: [
      { id: 'family-a', name: 'Solanaceae' },
      { id: 'family-b', name: 'Amaryllidaceae' },
    ],
    crops: [{ id: 'crop-a', name: 'Tomato', family_id: 'family-a' }],
  },
};

function setup({ enabled = true, results = {} } = {}) {
  fixture = { calls: [], downloads: [], imported: 0 };
  globalThis.__transferClient = {
    async rpc(name, args) {
      fixture.calls.push({ name, args });
      if (results[name]) return results[name];
      if (name === 'catalogue_import_enabled') return { data: enabled, error: null };
      if (name === 'export_catalogue') return { data: structuredClone(catalogue), error: null };
      if (name === 'import_catalogue')
        return {
          data: { tables: { plant_families: 2, crops: 1 }, ignoredColumns: {}, missingTables: [] },
          error: null,
        };
      throw new Error(`Unexpected call ${name}`);
    },
  };
}

async function render(locale = 'en') {
  if (!root) setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(
      h(
        m.I18nProvider,
        { locale },
        inWorkspace(
          m,
          h(m.CatalogueTransferPanel, {
            onImported: () => {
              fixture.imported += 1;
            },
          }),
        ),
      ),
    ),
  );
}

const buttons = () => [...document.querySelectorAll('button')];
const button = (label) => buttons().find((item) => item.textContent.trim() === label);

async function click(label) {
  const target = button(label);
  assert.ok(target, label);
  assert.equal(target.disabled, false, label);
  await act(async () => target.click());
}

async function upload(text) {
  const input = document.querySelector('input[type=file]');
  assert.ok(input, 'file input');
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [{ name: 'myco-catalogue.json', text: async () => text }],
  });
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
}

const text = (selector) => document.querySelector(selector)?.textContent ?? '';
const rpcNames = () => fixture.calls.map((call) => call.name);

test('import is hidden where the environment does not accept it, while export stays available', async () => {
  setup({ enabled: false });
  await render();
  assert.match(document.body.textContent, /Import is turned off in this environment/);
  assert.equal(button('Choose export file'), undefined);
  assert.equal(document.querySelector('input[type=file]'), null);
  assert.ok(button('Export catalogue'));
  assert.deepEqual(rpcNames(), ['catalogue_import_enabled']);
});

test('where import is on, its words say what an import does and name no place the file comes from', async () => {
  setup();
  await render();
  const said = document.body.textContent;
  assert.match(said, /Replace the whole catalogue with a catalogue export file\./);
  assert.match(said, /the catalogue’s photos are removed/);
  assert.match(said, /After one import, import turns itself off\./);
  assert.doesNotMatch(said, /production/i);
});

test('where import is off, its words say how it is turned on and name no place that refuses it', async () => {
  for (const [locale, words] of [
    ['en', /To import a file, turn it on as the deployment guide describes\./],
    ['it', /Per importare un file, attivala come descritto nella guida al deployment\./],
  ]) {
    setup({ enabled: false });
    await render(locale);
    assert.match(document.body.textContent, words);
    assert.doesNotMatch(document.body.textContent, /producti|produzion/i);
  }
});

test('a failed availability check keeps import hidden', async () => {
  setup({ results: { catalogue_import_enabled: { data: null, error: { code: 'PGRST202', message: 'missing' } } } });
  await render();
  assert.equal(button('Choose export file'), undefined);
});

test('export downloads the whole catalogue as a dated JSON file', async () => {
  setup();
  let blob;
  URL.createObjectURL = (value) => {
    blob = value;
    return 'blob:catalogue';
  };
  URL.revokeObjectURL = () => {};
  const clicks = [];
  const original = window.HTMLAnchorElement.prototype.click;
  window.HTMLAnchorElement.prototype.click = function () {
    clicks.push({ download: this.download, href: this.href });
  };
  try {
    await render();
    await click('Export catalogue');
  } finally {
    window.HTMLAnchorElement.prototype.click = original;
  }
  assert.deepEqual(clicks, [{ download: 'myco-catalogue-2026-12-13.json', href: 'blob:catalogue' }]);
  assert.deepEqual(JSON.parse(await blob.text()), catalogue);
  assert.equal(text('[role=status]'), 'Downloaded myco-catalogue-2026-12-13.json.');
});

test('import confirms the file contents before replacing the catalogue', async () => {
  setup();
  await render();
  await upload(JSON.stringify(catalogue));
  const dialog = document.querySelector('dialog[open]');
  assert.ok(dialog, 'confirmation');
  assert.match(dialog.textContent, /Replace the whole catalogue\?/);
  assert.match(dialog.textContent, /3 rows in 2 tables/);
  assert.match(dialog.textContent, /202612130082/);
  assert.match(dialog.textContent, /2026/);
  assert.equal(rpcNames().includes('import_catalogue'), false, 'nothing is imported before confirmation');
  await click('Replace catalogue');
  assert.deepEqual(fixture.calls.at(-1), { name: 'import_catalogue', args: { p_data: catalogue } });
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(text('[role=status]'), 'Imported 3 rows.');
  assert.equal(fixture.imported, 1);
});

test('a successful import turns import off: the panel says so and offers no second import', async () => {
  setup();
  await render();
  await upload(JSON.stringify(catalogue));
  await click('Replace catalogue');
  assert.equal(text('[role=status]'), 'Imported 3 rows.');
  assert.match(document.body.textContent, /Import is now turned off/);
  assert.equal(button('Choose export file'), undefined);
  assert.equal(document.querySelector('input[type=file]'), null);
  assert.deepEqual(rpcNames(), ['catalogue_import_enabled', 'import_catalogue'], 'no second question');
});

test('a database that applied its migrations by hand exports no schema version, shown as not recorded', async () => {
  setup();
  await render();
  await upload(JSON.stringify({ ...catalogue, schemaVersion: null }));
  const dialog = document.querySelector('dialog[open]');
  assert.ok(dialog, 'confirmation');
  assert.match(dialog.textContent, /Not recorded/);
});

test('cancelling the confirmation imports nothing', async () => {
  setup();
  await render();
  await upload(JSON.stringify(catalogue));
  await click('Cancel');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(rpcNames().includes('import_catalogue'), false);
  assert.equal(fixture.imported, 0);
});

test('files that are not catalogue exports are refused before any database call', async () => {
  setup();
  await render();
  for (const content of [
    'not json',
    '{"format":"myco-garden","formatVersion":1,"exportedAt":"x","tables":{}}',
    JSON.stringify({ ...catalogue, formatVersion: 2 }),
    JSON.stringify({ ...catalogue, tables: { crops: [1] } }),
    JSON.stringify({ ...catalogue, schemaVersion: undefined }),
    JSON.stringify({ ...catalogue, schemaVersion: 202612130082 }),
  ]) {
    await upload(content);
    assert.equal(document.querySelector('dialog[open]'), null, content);
    assert.equal(text('p[role=alert]'), 'This file is not a Myco catalogue export.');
  }
  assert.deepEqual(rpcNames(), ['catalogue_import_enabled']);
});

test('database refusals stay in the confirmation with a translated explanation', async () => {
  setup({
    results: { import_catalogue: { data: null, error: { code: '55000', message: 'Catalogue import is disabled' } } },
  });
  await render('it');
  await upload(JSON.stringify(catalogue));
  await click('Sostituisci catalogo');
  const dialog = document.querySelector('dialog[open]');
  assert.ok(dialog);
  assert.equal(dialog.querySelector('[role=alert]').textContent, 'L’importazione è disattivata in questo ambiente.');
  assert.equal(fixture.imported, 0);
});

// What an import of an older export answers: columns it skipped in one table, and the tables the file lacked.
const olderExport = (missingTables) => ({
  results: {
    import_catalogue: {
      data: {
        tables: { plant_families: 2, crops: 1 },
        ignoredColumns: { crops: ['old_field', 'older_field'] },
        missingTables,
      },
      error: null,
    },
  },
});

test('reports skipped columns and missing tables from older exports', async () => {
  setup(olderExport(['seed_mixtures']));
  await render();
  await upload(JSON.stringify(catalogue));
  await click('Replace catalogue');
  assert.equal(
    text('[role=status]'),
    'Imported 3 rows. Columns this database does not have were skipped: crops (old_field, older_field). The file has no data for: seed_mixtures. Those tables are now empty.',
  );
});

test('several missing tables are said as a list in English', async () => {
  setup(olderExport(['seed_mixtures', 'care_rules', 'products']));
  await render();
  await upload(JSON.stringify(catalogue));
  await click('Replace catalogue');
  assert.match(
    text('[role=status]'),
    /The file has no data for: seed_mixtures, care_rules, and products\. Those tables/,
  );
});

test('several missing tables are said as a list in Italian', async () => {
  setup(olderExport(['seed_mixtures', 'care_rules', 'products']));
  await render('it');
  await upload(JSON.stringify(catalogue));
  await click('Sostituisci catalogo');
  assert.match(
    text('[role=status]'),
    /Il file non contiene dati per: seed_mixtures, care_rules e products\. Queste tabelle/,
  );
});

test("a file chosen after a failed export shows the file's refusal, not the export's failure", async () => {
  setup({ results: { export_catalogue: { data: null, error: { code: '42501', message: 'denied' } } } });
  await render();
  await click('Export catalogue');
  assert.notEqual(text('[role=alert]'), '');
  await upload('not json');
  assert.equal(text('[role=alert]'), 'This file is not a Myco catalogue export.');
});

test('an export file is named after its day, or the day it is saved when its date cannot be read', () => {
  assert.equal(m.catalogueFileName('2026-12-20T09:00:00Z', '2026-12-22'), 'myco-catalogue-2026-12-20.json');
  assert.equal(m.catalogueFileName('not a date', '2026-12-22'), 'myco-catalogue-2026-12-22.json');
});

test('after an import, a translated name comes from the imported translations', async () => {
  setup();
  // The translations as the database holds them, before and after the import.
  const rows = {
    catalogue_translation_entries: () => [],
    catalogue_translations: () => [
      {
        entity: 'crops',
        entry_id: 'crop-a',
        locale: 'it',
        source_version: 1,
        version: 1,
        fields: { name: fixture.calls.some((call) => call.name === 'import_catalogue') ? 'Pomodoro' : 'Vecchio' },
      },
    ],
    catalogue_administrators: () => ({ user_id: 'admin' }),
  };
  // A query answers once awaited, whatever filters were chained on it.
  globalThis.__transferClient.from = (table) => {
    const answer = Promise.resolve().then(() => ({ data: rows[table](), error: null }));
    const query = Object.assign(answer, {
      select: () => query,
      order: () => query,
      range: () => query,
      eq: () => query,
      maybeSingle: () => query,
    });
    return query;
  };
  function CropName() {
    return h(
      'p',
      { id: 'crop-name' },
      m.useCatalogueText().name('crops', { id: 'crop-a', version: 1, name: 'Tomato' }),
    );
  }
  if (!root) setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(
      h(
        m.I18nProvider,
        { locale: 'it' },
        inWorkspace(m, h('div', null, h(CropName), h(m.CatalogueTransferPanel, { onImported() {} }))),
      ),
    ),
  );
  assert.equal(text('#crop-name'), 'Vecchio');
  await upload(JSON.stringify(catalogue));
  await click('Sostituisci catalogo');
  assert.equal(text('#crop-name'), 'Pomodoro');
});
