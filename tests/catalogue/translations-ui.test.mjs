import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { after, afterEach, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { JSDOM } from 'jsdom';
import { build } from 'vite';
const dom = new JSDOM('<html lang="en"><div id="root"></div></html>', { url: 'http://localhost/' });
for (const key of [
  'window',
  'document',
  'HTMLElement',
  'Element',
  'HTMLInputElement',
  'HTMLTextAreaElement',
  'HTMLSelectElement',
  'Event',
])
  globalThis[key] = dom.window[key];
window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
};
window.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
};
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { act, createElement: h } = await import('react');
const { createRoot } = await import('react-dom/client');
mkdirSync('node_modules/.tmp', { recursive: true });
const directory = mkdtempSync(resolve('node_modules/.tmp/myco-translation-'));
const client = join(directory, 'client.mjs');
writeFileSync(client, 'export const getSupabaseClient=()=>globalThis.__translationClient;');
const result = await build({
  configFile: false,
  envFile: false,
  logLevel: 'silent',
  plugins: [
    {
      name: 'translation-fixture',
      enforce: 'pre',
      resolveId(source) {
        if (source.endsWith('/supabase/client')) return client;
      },
    },
  ],
  build: {
    write: false,
    minify: false,
    lib: { entry: 'tests/catalogue/translation-modules.ts', formats: ['es'] },
    rolldownOptions: { external: ['react', 'react-dom', 'react/jsx-runtime'] },
  },
});
const file = join(directory, 'translation.mjs');
writeFileSync(file, (Array.isArray(result) ? result[0] : result).output.find((item) => item.type === 'chunk').code);
const m = await import(pathToFileURL(file).href);
let root, fixture;
afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = null;
});
after(() => {
  dom.window.close();
  rmSync(directory, { recursive: true, force: true });
});
const family = { id: 'family-a', name: 'Apiaceae', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 };
const crop = {
  id: 'crop-a',
  name: 'Carrot',
  notes: 'Original note',
  version: 4,
  familyId: family.id,
  plantSpacingCm: 30,
  rowSpacingCm: 40,
  borderDistanceCm: 15,
  scientificName: 'Daucus carota',
};
const catalogue = { families: [family], plants: [crop], cultivars: [], rules: [], isAdmin: true };
const snapshot = m.snapshotPlant(crop, catalogue);
const entry = {
  entity: 'plant_types',
  entry_id: crop.id,
  source_version: 4,
  label: 'Carrot',
  source: { name: 'Carrot', notes: 'Original note' },
  context: {},
};
function data(admin = true) {
  return {
    entries: [
      entry,
      { ...entry, entry_id: 'crop-b', label: 'Other crop', source: { name: 'Other crop', notes: '' } },
      {
        entity: 'plant_families',
        entry_id: family.id,
        source_version: 1,
        label: 'Apiaceae',
        source: { name: 'Apiaceae', notes: '' },
        context: {},
      },
    ],
    isAdmin: admin,
    translations: [
      {
        entity: 'plant_types',
        entry_id: crop.id,
        locale: 'it',
        source_version: 4,
        source_fields: entry.source,
        version: 1,
        fields: { name: 'Carota', notes: 'Nota italiana' },
      },
      {
        entity: 'plant_types',
        entry_id: crop.id,
        locale: 'en',
        source_version: 4,
        source_fields: entry.source,
        version: 1,
        fields: { name: 'Carrot', notes: null },
      },
      {
        entity: 'plant_families',
        entry_id: family.id,
        locale: 'it',
        source_version: 1,
        source_fields: { name: 'Apiaceae' },
        version: 1,
        fields: { name: 'Apiacee' },
      },
    ],
  };
}
function setup(admin = true) {
  fixture = { data: data(admin), calls: [], reads: [], gate: null, error: null };
  globalThis.__translationClient = {
    from(table) {
      const orders = [];
      return {
        select() {
          return this;
        },
        order(column) {
          orders.push(column);
          return this;
        },
        eq() {
          return this;
        },
        async maybeSingle() {
          return { data: admin ? { user_id: 'admin' } : null, error: null };
        },
        async range(start, end) {
          fixture.reads.push({ table, start, end, orders: [...orders] });
          const rows =
            table === 'catalogue_translations'
              ? (fixture.translationRows ?? fixture.data.translations)
              : (fixture.entryRows ?? fixture.data.entries);
          return { data: structuredClone(rows.slice(start, end + 1)), error: fixture.loadError ?? null };
        },
      };
    },
    async rpc(name, args) {
      fixture.calls.push({ name, args });
      if (fixture.gate) await fixture.gate;
      if (fixture.error) return { data: null, error: fixture.error };
      return {
        data: args.p_translations.map((change) => ({
          entity: args.p_entity,
          entry_id: args.p_entry_id,
          locale: change.locale,
          source_version: args.p_expected_source_version,
          source_fields: entry.source,
          version: change.expected_version + 1,
          fields: change.fields,
        })),
        error: null,
      };
    },
  };
}
function Probe() {
  const text = m.useCatalogueText(),
    nav = m.useWorkspaceNavigation();
  return h(
    'div',
    null,
    h('p', { id: 'saved-reference' }, text.plant(snapshot)),
    h('button', { onClick: () => nav.navigate('gardens') }, 'Leave catalogue'),
  );
}
async function render(locale = 'it', extras = {}) {
  root ??= createRoot(document.getElementById('root'));
  await act(async () =>
    root.render(
      h(
        m.I18nProvider,
        { locale },
        h(
          m.CatalogueTranslationsProvider,
          { userId: 'admin', initial: fixture.data, ...extras.provider },
          h(
            m.WorkspaceNavigation,
            {
              destination: 'catalogue',
              onNavigate: () => {
                fixture.left = true;
              },
            },
            h(m.PlantEntryForm, {
              kind: 'plant',
              families: catalogue.families,
              current: extras.newEntry ? undefined : crop,
              readOnly: !fixture.data.isAdmin,
              onSave: async () => {
                fixture.canonicalSaves = (fixture.canonicalSaves ?? 0) + 1;
              },
              onCancel: () => {},
            }),
            h(m.CropCultivarFields, { catalogue, plant: snapshot, onPlant: () => {} }),
            h(Probe),
          ),
        ),
      ),
    ),
  );
}
const element = (id) => document.getElementById(id) ?? document.querySelector(`[id$="-${id}"]`);
const visible = (selector) => [...document.querySelectorAll(selector)].filter((item) => !item.closest('[hidden]'));
const button = (label) =>
  visible('button').find((item) => item.textContent.trim() === label || item.getAttribute('aria-label') === label);
async function click(label) {
  assert.ok(button(label), label);
  assert.equal(button(label).disabled, false);
  await act(async () => button(label).click());
}
async function choose(id, value) {
  await act(async () => {
    const input = element(id);
    assert.ok(input, id);
    input.value = value;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
async function type(id, value) {
  await act(async () => {
    const input = element(id);
    assert.ok(input, id);
    Object.getOwnPropertyDescriptor(
      input.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype,
      'value',
    ).set.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
const openName = () => click('Lingue per Nome');

test('translated choices and saved references preserve canonical snapshots and distinguish historical renames from numeric revisions', async () => {
  setup();
  const before = structuredClone(catalogue),
    saved = structuredClone(snapshot);
  await render();
  assert.equal(document.getElementById('planting-crop').selectedOptions[0].textContent, 'Carota');
  assert.equal(document.getElementById('planting-family').options[1].textContent, 'Apiacee');
  assert.equal(document.getElementById('saved-reference').textContent, 'Carota');
  const text = m.catalogueText(fixture.data, 'it-IT');
  assert.equal(
    text.plant({ ...snapshot, typeVersion: 1 }),
    'Carota',
    'same captured source text permits spacing-only revisions',
  );
  assert.equal(text.plant({ ...snapshot, name: 'An older name', typeVersion: 1 }), 'An older name');
  assert.equal(text.field('plant_types', 'missing', 'name', 'Saved removed crop', 1), 'Saved removed crop');
  assert.equal(text.field('plant_types', crop.id, 'notes', 'Original note', 4), 'Nota italiana');
  assert.deepEqual(catalogue, before);
  assert.deepEqual(m.snapshotPlant(crop, catalogue), saved);
  assert.equal(fixture.calls.length, 0);
});

test('field language dialogs save both languages atomically, preserve unrelated translations and never submit the original entry', async () => {
  setup();
  await render();
  assert.equal(button('Traduzioni'), undefined);
  await openName();
  assert.equal(element('translation-name').value, 'Carota');
  assert.equal(document.querySelector('form form'), null);
  await type('translation-name', 'Carota <$&>');
  await choose('translation-language', 'en');
  assert.equal(element('translation-name').value, 'Carrot');
  await type('translation-name', 'Custom English');
  await choose('translation-language', 'it');
  assert.equal(element('translation-name').value, 'Carota <$&>');
  await click('Salva traduzioni');
  assert.equal(fixture.calls.length, 1);
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(fixture.calls[0].name, 'save_catalogue_translations');
  assert.deepEqual(
    fixture.calls[0].args.p_translations.map((row) => [row.locale, row.expected_version, row.fields.name]),
    [
      ['en', 1, 'Custom English'],
      ['it', 1, 'Carota <$&>'],
    ],
  );
  assert.equal(fixture.calls[0].args.p_translations[1].fields.notes, 'Nota italiana');
  assert.equal(document.getElementById('planting-crop').selectedOptions[0].textContent, 'Carota <$&>');
  assert.equal(document.getElementById('saved-reference').textContent, 'Carota <$&>');
  assert.equal(crop.name, 'Carrot');
  assert.equal(snapshot.name, 'Carrot');
  assert.equal(fixture.canonicalSaves, undefined);
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Carrot');
  await render('en-US');
  assert.equal(document.getElementById('planting-crop').selectedOptions[0].textContent, 'Custom English');
  assert.equal(fixture.calls.length, 1);
});

test('failed and pending field-language saves retain both drafts, block duplicate requests and allow explicit conflict reload', async () => {
  setup();
  await render();
  await openName();
  await type('translation-name', 'Carota draft');
  let finish;
  fixture.gate = new Promise((resolve) => {
    finish = resolve;
  });
  await click('Salva traduzioni');
  assert.equal(button('Salva traduzioni').disabled, true);
  assert.equal(button('Chiudi').disabled, true);
  await act(async () => button('Salva traduzioni').click());
  assert.equal(fixture.calls.length, 1);
  fixture.error = { code: '40001' };
  await act(async () => finish());
  assert.equal(element('translation-name').value, 'Carota draft');
  assert.match(document.querySelector('dialog').textContent, /La voce o la traduzione è cambiata/);
  assert.equal(document.getElementById('planting-crop').selectedOptions[0].textContent, 'Carota');
  fixture.error = null;
  fixture.gate = null;
  await click('Ricarica le lingue e scarta le modifiche');
  assert.equal(element('translation-name').value, 'Carota');
  assert.equal(fixture.calls.length, 1);
  await type('translation-name', 'Retry');
  await click('Salva traduzioni');
  assert.equal(fixture.calls[1].args.p_translations[0].expected_version, 1);
});

test('closing language drafts protects changes and restores the original form navigation guard', async () => {
  setup();
  await render();
  await type('catalogue-entry-notes', 'Unapplied original note');
  await openName();
  await type('translation-name', 'Bozza');
  await render('en');
  assert.equal(element('translation-name').value, 'Bozza');
  assert.equal(fixture.calls.length, 0);
  await render('it');
  await click('Chiudi');
  assert.match(document.querySelector('dialog').textContent, /Scarta ed esci/);
  await click('Resta');
  assert.equal(element('translation-name').value, 'Bozza');
  await click('Chiudi');
  await click('Scarta ed esci');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(fixture.calls.length, 0);
  assert.equal(document.getElementById('catalogue-entry-notes').value, 'Unapplied original note');
  await click('Leave catalogue');
  assert.equal(fixture.left, undefined);
  assert.match(document.querySelector('dialog').textContent, /Salva ed esci/);
  await click('Resta');
  assert.equal(document.getElementById('catalogue-entry-notes').value, 'Unapplied original note');
});

test('readers can view field languages without write controls; a failed load leaves original fields intact', async () => {
  setup(false);
  await render();
  await openName();
  assert.equal(element('translation-name').disabled, true);
  assert.equal(button('Salva traduzioni'), undefined);
  await act(async () => root.unmount());
  root = null;
  setup();
  fixture.loadError = { code: 'PGRST205' };
  await render('it', { provider: { initial: undefined } });
  await openName();
  assert.match(
    document.querySelector('dialog').textContent,
    /Impossibile caricare o salvare le traduzioni del catalogo/,
  );
  assert.equal(document.getElementById('planting-crop').selectedOptions[0].textContent, 'Carrot');
  assert.equal(fixture.calls.length, 0);
});

test('new entries and changed original text explain that the source must be saved first', async () => {
  setup();
  await render('it', { newEntry: true });
  await openName();
  assert.match(document.querySelector('dialog').textContent, /Memorizza la voce originale/);
  assert.equal(button('Salva traduzioni'), undefined);
  assert.equal(fixture.calls.length, 0);
  await click('Chiudi');
  await act(async () => root.unmount());
  root = null;
  await render();
  await type('catalogue-entry-name', 'Original renamed but not saved');
  await openName();
  assert.match(document.querySelector('dialog').textContent, /Memorizza o ricarica/);
  assert.equal(element('translation-name').disabled, true);
  assert.equal(button('Salva traduzioni'), undefined);
});

test('fallback and intentional blank notes remain distinct and only translatable text gets a language button', async () => {
  setup();
  await render();
  assert.ok(button('Lingue per Nome'));
  assert.equal(button('Lingue per Nome scientifico'), undefined);
  await click('Lingue per Note (facoltative)');
  assert.equal(document.querySelector('dialog fieldset legend').textContent, 'Note');
  await type('translation-notes', '');
  await click('Salva traduzioni');
  assert.equal(fixture.calls[0].args.p_translations[0].fields.notes, '');
  assert.equal(fixture.calls[0].args.p_translations[0].fields.name, 'Carota');
  assert.equal(m.isTranslatableCatalogueField('plant_types', 'scientific_name'), false);
  assert.equal(m.isTranslatableCatalogueField('calendar_profiles', 'code'), false);
  for (const entity of m.catalogueEntities) assert.ok(m.translatableCatalogueFields[entity].length, entity);
});

test('translation reads paginate both views and preserve source fields and independently scoped administrator access', async () => {
  setup();
  fixture.entryRows = Array.from({ length: 401 }, (_, i) => ({ ...entry, entry_id: `entry-${i}` }));
  fixture.translationRows = Array.from({ length: 201 }, (_, i) => ({
    ...fixture.data.translations[0],
    entry_id: `entry-${i}`,
  }));
  const result = await m.loadTranslations('admin');
  assert.equal(result.entries.length, 401);
  assert.equal(result.translations.length, 201);
  assert.equal(result.isAdmin, true);
  assert.deepEqual(
    fixture.reads.filter((row) => row.table === 'catalogue_translation_entries').map((row) => row.start),
    [0, 200, 400],
  );
  assert.deepEqual(
    fixture.reads.filter((row) => row.table === 'catalogue_translations').map((row) => row.orders),
    [
      ['entity', 'entry_id', 'locale'],
      ['entity', 'entry_id', 'locale'],
    ],
  );
  assert.deepEqual(result.translations[0].source_fields, entry.source);
});

test('language and translation messages have Italian text and identical interpolation fields', () => {
  const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
  for (const [key, value] of Object.entries(m.catalogues.en).filter(
    ([key]) => key.startsWith('translation.') || key.startsWith('language.'),
  )) {
    assert.ok(m.catalogues.it[key], key);
    assert.deepEqual(placeholders(value), placeholders(m.catalogues.it[key]), key);
  }
});

test('opening a field refreshes authoritative translation revisions before saving', async () => {
  setup();
  fixture.translationRows = fixture.data.translations.map((row) =>
    row.entry_id === crop.id && row.locale === 'it'
      ? { ...row, version: 3, fields: { ...row.fields, name: 'Nuova carota' } }
      : row,
  );
  await render();
  await openName();
  assert.equal(element('translation-name').value, 'Nuova carota');
  await type('translation-name', 'Carota aggiornata');
  await click('Salva traduzioni');
  assert.equal(fixture.calls[0].args.p_translations[0].expected_version, 3);
  assert.equal(fixture.calls[0].args.p_expected_source_version, crop.version);
});
