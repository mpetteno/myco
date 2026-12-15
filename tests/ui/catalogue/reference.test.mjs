import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { catalogueFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement, createRoot, root, setRoot, unmount } from '../../support/ui/dom.mjs';

const {
  ReferenceCataloguePanel,
  GrowingCalendar,
  GardenCreateForm,
  GardenLocationForm,
  I18nProvider,
  CatalogueTranslationsProvider,
} = await loadModule('tests/ui/catalogue/reference-modules.ts', 'ui', {
  plugins: [standInPlugin()],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const button = (text) => [...document.querySelectorAll('button')].find((item) => item.textContent.trim() === text);

async function click(text) {
  assert.ok(button(text), 'Missing ' + text);
  await act(async () => button(text).click());
}

async function change(id, value) {
  const element = document.getElementById(id);
  assert.ok(element, 'Missing ' + id);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      element.tagName === 'SELECT' ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype,
      'value',
    ).set.call(element, value);
    element.dispatchEvent(new window.Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

const empty = () =>
  Object.fromEntries(
    [
      'plant_cultivars',
      'plant_guidance',
      'plant_depths',
      'calendar_profiles',
      'calendar_coverage',
      'plant_calendar_entries',
      'rotation_rules',
      'mulch_categories',
      'plant_types',
      'plant_families',
      'calendar_windows',
    ].map((key) => [key, []]),
  );

// The catalogue as loadCatalogue reads it from the reference rows, so both stay in step.
const catalogueOf = (data) => ({
  isAdmin: data.isAdmin,
  rules: [],
  families: data.plant_families.map((row) => ({
    ...row,
    plantSpacingCm: row.plant_spacing_cm ?? null,
    rowSpacingCm: row.row_spacing_cm ?? null,
  })),
  plants: data.plant_types.map((row) => ({
    ...row,
    familyId: row.family_id,
    plantSpacingCm: row.plant_spacing_cm ?? null,
    rowSpacingCm: row.row_spacing_cm ?? null,
  })),
  cultivars: data.plant_cultivars.map((row) => ({
    ...row,
    plantTypeId: row.plant_type_id,
    plantSpacingCm: row.plant_spacing_cm ?? null,
    rowSpacingCm: row.row_spacing_cm ?? null,
    borderDistanceCm: row.border_distance_cm ?? null,
    livingMulchEnabled: row.living_mulch_enabled ?? null,
  })),
});

// The stand-ins' fixture for the reference rows `data`.
const referenceFixture = (data) =>
  catalogueFixture({
    references: data,
    get catalogue() {
      return catalogueOf(this.references);
    },
    writes: [],
    removals: [],
  });

async function open(Component, props, data) {
  globalThis.__fixture = referenceFixture(data);
  setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(createElement(Component, props)));
}

test('readers browse cultivar guidance without management controls; admin errors preserve overrides', async () => {
  const data = {
    ...empty(),
    isAdmin: false,
    plant_types: [{ id: 'melon', name: 'Watermelon' }],
    plant_cultivars: [
      {
        id: 'crimson',
        name: 'Crimson Sweet',
        plant_type_id: 'melon',
        version: 1,
        notes: '',
        plant_spacing_cm: 120,
        row_spacing_cm: null,
        border_distance_cm: null,
        living_mulch_enabled: null,
      },
    ],
  };
  await open(ReferenceCataloguePanel, { userId: 'reader', section: 'plant_cultivars' }, data);
  assert.match(document.body.textContent, /Crimson Sweet/);
  assert.equal(button('Add entry'), undefined);
  assert.equal(button('Edit'), undefined);
  assert.equal(button('Remove'), undefined);
  await unmount();
  await open(ReferenceCataloguePanel, { userId: 'admin', section: 'plant_cultivars' }, { ...data, isAdmin: true });
  await click('Edit');
  await change('details-plant_spacing_cm', '130');
  globalThis.__fixture.saveError = '40001';
  await click('Save');
  assert.match(document.body.textContent, /changed/);
  assert.equal(document.getElementById('details-plant_spacing_cm').value, '130');
  // A refused save writes nothing; the next one sends the kept overrides.
  globalThis.__fixture.saveError = null;
  await click('Save');
  assert.equal(globalThis.__fixture.writes[0].draft.details.row_spacing_cm, '');
  assert.equal(globalThis.__fixture.writes[0].version, 1);
});

test('cultivar removal is admin-only, reports living-mulch dependencies and is unavailable in other sections', async () => {
  const data = {
    ...empty(),
    isAdmin: true,
    plant_types: [{ id: 'tomato', name: 'Tomato' }],
    plant_cultivars: [{ id: 'datterini', name: 'Datterini', plant_type_id: 'tomato', version: 4, notes: '' }],
    calendar_profiles: [{ id: 'italy', name: 'Italy', code: 'italy', notes: '' }],
  };
  await open(ReferenceCataloguePanel, { userId: 'admin', section: 'plant_cultivars' }, data);
  await click('Remove');
  assert.match(document.querySelector('dialog').textContent, /Remove Datterini\?/);
  await click('Cancel');
  assert.equal(globalThis.__fixture.removals.length, 0);
  await click('Remove');
  globalThis.__fixture.removalError = '23503';
  await click('Remove from catalogue');
  assert.match(document.querySelector('dialog').textContent, /used by a living mulch type/);
  assert.equal(globalThis.__fixture.removals[0].current.id, 'datterini');
  assert.equal(globalThis.__fixture.removals[0].current.version, 4);
  assert.ok(button('Edit'));
  globalThis.__fixture.removalError = null;
  await click('Remove from catalogue');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(button('Remove'), undefined);
  assert.match(document.body.textContent, /Catalogue entry removed/);
  await unmount();
  await open(ReferenceCataloguePanel, { userId: 'admin', section: 'calendar_profiles' }, data);
  assert.ok(button('Edit'));
  assert.equal(button('Remove'), undefined);
});

test('garden creation requires a region, retains an optional city and saves without a lookup', async () => {
  const created = [];
  await open(GardenCreateForm, { onCreate: async (document) => created.push(document) }, {});
  await change('new-garden-name', 'Garden');
  await change('new-garden-width', '100');
  await change('new-garden-length', '100');
  await click('Create garden');
  assert.equal(created.length, 0);
  assert.match(document.body.textContent, /Choose a supported garden region/);
  await change('garden-location-city', ' Milano ');
  await change('garden-location-region', 'IT-25');
  await click('Create garden');
  assert.deepEqual(created[0].location, {
    countryCode: 'IT',
    regionCode: 'IT-25',
    displayName: 'Milano, Lombardia',
    city: 'Milano',
  });
  assert.equal(button('Find location'), undefined);
  await change('garden-location-region', 'IT-21');
  assert.equal(document.getElementById('garden-location-city').value, ' Milano ');
  await click('Create garden');
  assert.equal(created[1].location.displayName, 'Milano, Piemonte');
  await change('garden-location-region', '');
  await click('Create garden');
  assert.equal(created.length, 2);
  await change('garden-location-city', ' ');
  await change('garden-location-region', 'IT-25');
  await click('Create garden');
  assert.deepEqual(created[2].location, { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' });
});

test('an existing garden keeps its location until its fields are edited', async () => {
  const location = {
    displayName: 'Milano, Lombardia',
    city: 'Milano',
    countryCode: 'IT',
    regionCode: 'IT-25',
  };
  const saved = [];
  await open(GardenLocationForm, { initial: location, onSave: (value) => saved.push(value) }, {});
  assert.equal(document.getElementById('garden-location-region').value, 'IT-25');
  await click('Save location');
  assert.deepEqual(saved, [location]);
  await change('garden-location-city', 'Bergamo');
  await click('Save location');
  assert.deepEqual(saved[1], {
    countryCode: 'IT',
    regionCode: 'IT-25',
    displayName: 'Bergamo, Lombardia',
    city: 'Bergamo',
  });
  await change('garden-location-region', '');
  assert.equal(button('Save location').disabled, true);
  await change('garden-location-city', '');
  await change('garden-location-region', 'IT-52');
  await click('Save location');
  assert.deepEqual(saved[2], { countryCode: 'IT', regionCode: 'IT-52', displayName: 'Toscana' });
});

test('changing the session language updates cultivar details, inherited guidance and catalogue removal names', async () => {
  const data = {
    ...empty(),
    isAdmin: false,
    plant_families: [{ id: 'mallow', name: 'Mallow family', version: 1 }],
    plant_types: [{ id: 'okra', name: 'Okra', family_id: 'mallow', version: 1 }],
    plant_cultivars: [{ id: 'okra-variety', name: 'Okra variety', plant_type_id: 'okra', version: 1 }],
    plant_guidance: [
      { id: 'care', plant_type_id: 'okra', cultivar_id: null, watering_notes: 'Water regularly.', version: 1 },
      {
        id: 'own-care',
        plant_type_id: 'okra',
        cultivar_id: 'okra-variety',
        watering_notes: null,
        tolerates_shade: false,
        version: 1,
      },
    ],
    calendar_profiles: [{ id: 'calendar', name: 'Growing calendar', version: 1 }],
    plant_calendar_entries: [
      {
        id: 'sowing',
        plant_type_id: 'okra',
        cultivar_id: null,
        calendar_profile_id: 'calendar',
        activity: 'seedbed_sowing',
        planting_method: 'seed',
        notes: 'Start in a heated seedbed.',
        version: 1,
      },
    ],
    calendar_windows: [{ id: 'window', calendar_entry_id: 'sowing', start_month: 1, end_month: 12, version: 1 }],
  };
  const translations = {
    entries: [],
    isAdmin: true,
    translations: [
      ['plant_families', 'mallow', 'name', 'Famiglia delle malve'],
      ['plant_types', 'okra', 'name', 'Gombo'],
      ['plant_cultivars', 'okra-variety', 'name', 'Varietà di gombo'],
      ['plant_guidance', 'care', 'watering_notes', 'Annaffiare regolarmente.'],
      ['plant_calendar_entries', 'sowing', 'notes', 'Seminare in un semenzaio riscaldato.'],
    ].map(([entity, entry_id, field, value]) => ({
      entity,
      entry_id,
      locale: 'it',
      source_version: 1,
      version: 1,
      fields: { [field]: value },
    })),
  };
  globalThis.__fixture = referenceFixture(data);
  setRoot(createRoot(document.getElementById('root')));
  const render = (locale, Component = ReferenceCataloguePanel, key = 'catalogue') =>
    act(async () =>
      root.render(
        createElement(
          I18nProvider,
          { locale },
          createElement(
            CatalogueTranslationsProvider,
            { userId: 'reader', initial: translations },
            createElement(Component, { key, userId: 'reader', section: 'plant_cultivars' }),
          ),
        ),
      ),
    );
  await render('it');
  assert.match(document.body.textContent, /Varietà di gombo/);
  const openVariety = document.querySelector('[data-detail-entry="okra-variety"]');
  await act(async () => openVariety.click());
  assert.match(document.body.textContent, /Varietà · Gombo/);
  assert.match(document.getElementById('care-watering_notes').placeholder, /Annaffiare regolarmente\./);
  assert.equal(document.getElementById('calendar-sowing-notes').value, 'Seminare in un semenzaio riscaldato.');
  await render('en');
  assert.match(document.body.textContent, /Cultivar · Okra/);
  assert.match(document.getElementById('care-watering_notes').placeholder, /Water regularly\./);
  assert.equal(document.getElementById('calendar-sowing-notes').value, 'Start in a heated seedbed.');

  await render('it', GrowingCalendar, 'seasonal');
  assert.match(document.body.textContent, /Seminare in un semenzaio riscaldato\./);
  await render('en', GrowingCalendar, 'seasonal');
  assert.match(document.body.textContent, /Start in a heated seedbed\./);

  data.isAdmin = true;
  await render('it', ReferenceCataloguePanel, 'admin-preview');
  await act(async () => document.querySelector('[data-detail-entry="okra-variety"]').click());
  assert.equal(document.getElementById('details-name').value, 'Okra variety');
  assert.match(document.body.textContent, /In questa sessione: Varietà di gombo/);
  assert.match(document.body.textContent, /In questa sessione: Seminare in un semenzaio riscaldato\./);

  await render('it', ReferenceCataloguePanel, 'admin');
  const remove = document.querySelector('button[aria-label*="Varietà di gombo"]:not([data-detail-entry])');
  assert.ok(remove);
  await act(async () => remove.click());
  assert.match(document.querySelector('dialog').textContent, /Varietà di gombo/);
  await render('en', ReferenceCataloguePanel, 'admin');
  assert.match(document.querySelector('dialog').textContent, /Okra variety/);
  assert.deepEqual(globalThis.__fixture.writes, []);
  assert.deepEqual(globalThis.__fixture.removals, []);
});
