import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { shellRoot } from '../../support/shell.mjs';
import {
  act,
  createElement as h,
  createRoot as createReactRoot,
  root,
  seedTranslations,
  setRoot,
  unmount,
} from '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/catalogue/translation-modules.ts', 'translation', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  supabaseClient: 'globalThis.__translationClient',
});

const createRoot = shellRoot({ createRoot: createReactRoot, createElement: h, WorkspaceShell: m.WorkspaceShell });
let fixture;

after(cleanupModules);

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
  entity: 'crops',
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
        entity: 'crops',
        entry_id: crop.id,
        locale: 'it',
        source_version: 4,
        source_fields: entry.source,
        version: 1,
        fields: { name: 'Carota', notes: 'Nota italiana' },
      },
      {
        entity: 'crops',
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
      const saved = args.p_translations.map((change) => ({
        entity: args.p_entity,
        entry_id: args.p_entry_id,
        locale: change.locale,
        source_version: args.p_expected_source_version,
        source_fields: entry.source,
        version: change.expected_version + 1,
        fields: change.fields,
      }));
      // What the next read answers: the saved rows in place of their old versions.
      const same = (row, other) =>
        row.entity === other.entity && row.entry_id === other.entry_id && row.locale === other.locale;
      const rows = fixture.translationRows ?? fixture.data.translations;
      const kept = rows.filter((row) => !saved.some((other) => same(row, other)));
      if (fixture.translationRows) fixture.translationRows = [...kept, ...saved];
      else fixture.data.translations = [...kept, ...saved];
      return { data: structuredClone(saved), error: null };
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
  // The translations are in the store before the screen first reads them, unless the test wants them read.
  if (!root && !extras.unread) seedTranslations(structuredClone(fixture.data));
  if (!root) setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(
      h(
        m.I18nProvider,
        { locale },
        h(
          'div',
          null,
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
            h(m.CropCultivarFields, { catalogue, crop: snapshot, onCrop: () => {} }),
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
  assert.equal(text.field('crops', { id: 'missing', version: 1 }, 'name', 'Saved removed crop'), 'Saved removed crop');
  assert.equal(text.field('crops', { id: crop.id, version: 4 }, 'notes', 'Original note'), 'Nota italiana');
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

test('a saved translation is read again with the catalogue, before the dialog closes', async () => {
  setup();
  await render();
  await openName();
  await type('translation-name', 'Carota nuova');
  const before = fixture.reads.length;
  await click('Salva traduzioni');
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(fixture.reads.length > before, 'the translations are read from the server again');
  assert.equal(document.getElementById('saved-reference').textContent, 'Carota nuova');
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
  assert.match(
    document.querySelector('dialog').textContent,
    /Qualcuno ha modificato questo elemento\. Ricarica e riprova\./,
  );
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

const sharedPrompt = { todo: 'red: the language form’s Close with changes opens the shared leave prompt (Stage 6zi)' };

test(
  'the language form’s Close with changes opens the shared leave prompt: Stay keeps the draft, Save and leave saves and closes',
  sharedPrompt,
  async () => {
    setup();
    await render();
    await openName();
    await type('translation-name', 'Carota cambiata');
    await click('Chiudi editor delle lingue');
    const titles = () => [...document.querySelectorAll('dialog[open] h2')].map((item) => item.textContent);
    assert.ok(titles().includes('Modifiche non salvate'), 'the shared prompt opens over the dialog');
    await click('Resta');
    assert.equal(element('translation-name').value, 'Carota cambiata');
    assert.equal(titles().includes('Modifiche non salvate'), false);
    await click('Chiudi editor delle lingue');
    await click('Salva ed esci');
    assert.equal(fixture.calls.length, 1);
    assert.equal(document.querySelector('dialog'), null);
  },
);

test('readers can view field languages without write controls; a failed load leaves original fields intact', async () => {
  setup(false);
  await render();
  await openName();
  assert.equal(element('translation-name').disabled, true);
  assert.equal(button('Salva traduzioni'), undefined);
  await unmount();
  setup();
  fixture.loadError = { code: 'PGRST205' };
  await render('it', { unread: true });
  await openName();
  assert.match(document.querySelector('dialog').textContent, /Qualcosa è andato storto\. Riprova\./);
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
  await unmount();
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
  assert.equal(m.isTranslatableCatalogueField('crops', 'scientific_name'), false);
  assert.equal(m.isTranslatableCatalogueField('calendar_profiles', 'code'), false);
  for (const entity of m.catalogueEntities) assert.ok(m.translatableCatalogueFields[entity].length, entity);
});

test('translation reads paginate both views and preserve source fields', async () => {
  setup();
  fixture.entryRows = Array.from({ length: 401 }, (_, i) => ({ ...entry, entry_id: `entry-${i}` }));
  fixture.translationRows = Array.from({ length: 201 }, (_, i) => ({
    ...fixture.data.translations[0],
    entry_id: `entry-${i}`,
  }));
  const result = await m.loadTranslations();
  assert.equal(result.entries.length, 401);
  assert.equal(result.translations.length, 201);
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

test('opening the languages of a field reads no translations again: it shows what the app already holds', async () => {
  setup();
  await render();
  const before = fixture.reads.length;
  await openName();
  assert.equal(element('translation-name').value, 'Carota');
  assert.equal(fixture.reads.length, before);
});
