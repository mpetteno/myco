import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { shellRoot } from '../../support/shell.mjs';
import {
  act,
  createElement as h,
  createRoot as createReactRoot,
  queries,
  root,
  seedTranslations,
  setRoot,
  cropOptions,
} from '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/catalogue/translation-modules.ts', 'translation', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  supabaseClient: 'globalThis.__translationClient',
});

const createRoot = shellRoot({ createRoot: createReactRoot, createElement: h, AppProviders: m.AppProviders });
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

const catalogue = { families: [family], crops: [crop], cultivars: [], rules: [] };
const snapshot = m.snapshotCrop(crop, catalogue);

const entry = {
  entity: 'crops',
  entry_id: crop.id,
  source_version: 4,
  label: 'Carrot',
  source: { name: 'Carrot', notes: 'Original note' },
  context: {},
};

function data() {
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
  fixture = { admin, data: data(), calls: [], reads: [], gate: null, error: null };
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
    h('p', { id: 'saved-reference' }, text.crop(snapshot)),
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
            m.WorkspaceNavigationProvider,
            {
              destination: 'catalogue',
              onNavigate: () => {
                fixture.left = true;
              },
            },
            h(m.PlantEntryForm, {
              kind: 'crop',
              families: catalogue.families,
              current: extras.newEntry ? undefined : crop,
              readOnly: !fixture.admin,
              onSave: async () => {
                fixture.canonicalSaves = (fixture.canonicalSaves ?? 0) + 1;
              },
              onCancel: () => {},
            }),
            h(m.CropPickerField, { catalogue, crop: snapshot, onCrop: () => {} }),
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
  assert.equal(document.getElementById('planting-crop').value, 'Carota');
  await act(async () => document.getElementById('planting-crop').click());
  assert.deepEqual(
    [...cropOptions()[0].children].map((part) => part.textContent),
    ['Carota', 'Apiacee'],
  );
  assert.equal(document.getElementById('saved-reference').textContent, 'Carota');
  const text = m.catalogueText(fixture.data, 'it-IT');
  assert.equal(
    text.crop({ ...snapshot, typeVersion: 1 }),
    'Carota',
    'same captured source text permits spacing-only revisions',
  );
  assert.equal(text.crop({ ...snapshot, name: 'An older name', typeVersion: 1 }), 'An older name');
  assert.equal(text.field('crops', { id: 'missing', version: 1 }, 'name', 'Saved removed crop'), 'Saved removed crop');
  assert.equal(text.field('crops', { id: crop.id, version: 4 }, 'notes', 'Original note'), 'Nota italiana');
  assert.deepEqual(catalogue, before);
  assert.deepEqual(m.snapshotCrop(crop, catalogue), saved);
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
  assert.equal(document.getElementById('planting-crop').value, 'Carota <$&>');
  assert.equal(document.getElementById('saved-reference').textContent, 'Carota <$&>');
  assert.equal(crop.name, 'Carrot');
  assert.equal(snapshot.name, 'Carrot');
  assert.equal(fixture.canonicalSaves, undefined);
  // The form's field holds the text in the person's language, not the original.
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Carota <$&>');
  await render('en-US');
  assert.equal(document.getElementById('planting-crop').value, 'Custom English');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Custom English');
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
  assert.equal(button('Salvataggio…').disabled, true);
  assert.equal(button('Chiudi').disabled, true);
  await act(async () => button('Salvataggio…').click());
  assert.equal(fixture.calls.length, 1);
  fixture.error = { code: '40001' };
  await act(async () => finish());
  assert.equal(element('translation-name').value, 'Carota draft');
  assert.match(
    document.querySelector('dialog').textContent,
    /Qualcuno ha modificato questo elemento\. Ricarica e riprova\./,
  );
  assert.equal(document.getElementById('planting-crop').value, 'Carota');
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

test('the language form’s Close with changes opens the shared leave prompt: Stay keeps the draft, Save and leave saves and closes', async () => {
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
});

test('a failed load of the translations leaves original fields intact', async () => {
  setup();
  fixture.loadError = { code: 'PGRST205' };
  await render('it', { unread: true });
  await openName();
  assert.match(document.querySelector('dialog').textContent, /Qualcosa è andato storto\. Riprova\./);
  assert.equal(document.getElementById('planting-crop').value, 'Carrot');
  assert.equal(fixture.calls.length, 0);
});

test('a new entry explains that it must be saved before it has other languages', async () => {
  setup();
  await render('it', { newEntry: true });
  await openName();
  assert.match(document.querySelector('dialog').textContent, /Salva la voce originale/);
  assert.equal(button('Salva traduzioni'), undefined);
  assert.equal(fixture.calls.length, 0);
});

test('text typed and not saved explains that the entry must be saved or read again first', async () => {
  setup();
  await render();
  await type('catalogue-entry-name', 'Italiano scritto e non salvato');
  await openName();
  assert.match(document.querySelector('dialog').textContent, /Salva o ricarica/);
  assert.equal(element('translation-name').disabled, true);
  assert.equal(button('Salva traduzioni'), undefined);
});

test('a field with no translation holds the original, which typed over must be saved first', async () => {
  setup();
  fixture.data.translations[0].fields.notes = null;
  await render();
  assert.equal(document.getElementById('catalogue-entry-notes').value, 'Original note');
  await type('catalogue-entry-notes', 'Changed original');
  await click('Lingue per Note (facoltative)');
  assert.match(document.querySelector('dialog').textContent, /Salva o ricarica/);
  assert.equal(button('Salva traduzioni'), undefined);
});

test('after a save, the languages written are the one typed in and those copied from an inherited entry', () => {
  const inherited = { id: 'rule-family', version: 1, name: 'Water well', notes: 'Every week.' };
  const row = (locale, name, notes) => ({
    entity: 'care_rules',
    entry_id: inherited.id,
    locale,
    source_version: 1,
    source_fields: { name: inherited.name, notes: inherited.notes },
    version: 1,
    fields: { name, notes, condition_notes: null, then_name: null },
  });
  const translations = { entries: [], translations: [row('it', 'Annaffia bene', 'Ogni settimana.')] };
  const save = {
    entity: 'care_rules',
    written: { id: 'rule-crop', version: 1 },
    saved: { name: 'Water well', notes: 'Every other week.' },
    copiedFrom: inherited,
  };
  // The name was kept, so it keeps its Italian; the notes were rewritten, so theirs does not follow.
  assert.deepEqual(m.translationChanges(translations, 'en', save), [
    {
      locale: 'it',
      current: undefined,
      fields: { name: 'Annaffia bene', notes: null, condition_notes: null, then_name: null },
    },
  ]);
  // What is typed goes into the person's language alone, and the rest of it stays.
  assert.deepEqual(m.translationChanges(translations, 'it-IT', { ...save, edits: { notes: ' Ogni due. ' } }), [
    {
      locale: 'it',
      current: undefined,
      fields: { name: 'Annaffia bene', notes: 'Ogni due.', condition_notes: null, then_name: null },
    },
  ]);
  assert.deepEqual(m.translationChanges(translations, 'en', { ...save, copiedFrom: undefined }), []);
  // The database gives an entry's own care rule the words it kept: nothing is left to write then.
  const copy = { ...row('it', 'Annaffia bene', null), entry_id: 'rule-crop' };
  const given = { entries: [], translations: [...translations.translations, copy] };
  assert.deepEqual(m.translationChanges(given, 'en', save), []);
  const [typed] = m.translationChanges(given, 'it', { ...save, edits: { notes: 'Ogni due.' } });
  assert.equal(typed.current, copy);
});

test('a language the database wrote itself for a copied entry is written over; another’s change is not', async () => {
  setup();
  seedTranslations(structuredClone(fixture.data));
  const inherited = { id: 'rule-family', version: 1, name: 'Water well' };
  const given = (entryId, name) => ({
    entity: 'care_rules',
    entry_id: entryId,
    locale: 'it',
    source_version: 1,
    source_fields: { name: 'Water well' },
    version: 1,
    fields: { name },
  });
  // Since the translations were read, the save gave the new rule its Italian words.
  fixture.data.translations.push(given('rule-crop', 'Annaffia bene'));
  // Someone else has changed the crop's, which this form still shows as it was.
  fixture.data.translations[0] = { ...fixture.data.translations[0], version: 2 };
  const own = {
    entity: 'care_rules',
    written: { id: 'rule-crop', version: 1 },
    saved: { name: 'Water well' },
    copiedFrom: inherited,
    edits: { name: 'Annaffia molto' },
  };
  const changed = {
    entity: 'crops',
    written: { id: crop.id, version: 4 },
    saved: crop,
    edits: { name: 'Carota dolce' },
  };
  await m.saveTexts(queries(), 'it', [own, changed]);
  assert.deepEqual(
    fixture.calls.map((call) => [call.args.p_entry_id, call.args.p_translations[0].expected_version]),
    [
      ['rule-crop', 1],
      [crop.id, 1],
    ],
  );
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
  fixture.entryRows = Array.from({ length: 2001 }, (_, i) => ({ ...entry, entry_id: `entry-${i}` }));
  fixture.translationRows = Array.from({ length: 1001 }, (_, i) => ({
    ...fixture.data.translations[0],
    entry_id: `entry-${i}`,
  }));
  const result = await m.loadTranslations();
  assert.equal(result.entries.length, 2001);
  assert.equal(result.translations.length, 1001);
  assert.deepEqual(
    fixture.reads.filter((row) => row.table === 'catalogue_translation_entries').map((row) => row.start),
    [0, 1000, 2000],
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
  for (const [key, value] of Object.entries(m.messageTables.en).filter(
    ([key]) => key.startsWith('translation.') || key.startsWith('language.'),
  )) {
    assert.ok(m.messageTables.it[key], key);
    assert.deepEqual(placeholders(value), placeholders(m.messageTables.it[key]), key);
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
