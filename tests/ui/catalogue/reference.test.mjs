import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { tick } from '../../support/async.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { catalogueFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement, createRoot, readAgain, root, setRoot, unmount } from '../../support/ui/dom.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

const {
  ReferenceCataloguePanel,
  CultivarSection,
  SeasonalGuidance,
  CreateFormWithSave,
  GardenLocationForm,
  I18nProvider,
  gardenErrors,
  toDataError,
  WorkspaceNavigationProvider,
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
      'plant_guidance',
      'plant_depths',
      'calendar_profiles',
      'calendar_coverage',
      'plant_calendar_entries',
      'rotation_rules',
      'care_rules',
      'mulch_categories',
      'calendar_windows',
    ].map((key) => [key, []]),
  );

// The stand-ins' fixture for the rows `data`: its crops, families and cultivars, written as columns,
// become the plant catalogue as loadCatalogue reads them; the rest are the reference tables.
function referenceFixture({ isAdmin = false, crops = [], plant_families = [], plant_cultivars = [], ...references }) {
  const catalogue = {
    rules: [],
    families: plant_families.map((row) => ({
      ...row,
      plantSpacingCm: row.plant_spacing_cm ?? null,
      rowSpacingCm: row.row_spacing_cm ?? null,
    })),
    crops: crops.map((row) => ({
      ...row,
      familyId: row.family_id,
      plantSpacingCm: row.plant_spacing_cm ?? null,
      rowSpacingCm: row.row_spacing_cm ?? null,
    })),
    cultivars: plant_cultivars.map((row) => ({
      ...row,
      cropId: row.crop_id,
      plantSpacingCm: row.plant_spacing_cm ?? null,
      rowSpacingCm: row.row_spacing_cm ?? null,
      borderDistanceCm: row.border_distance_cm ?? null,
      livingMulchEnabled: row.living_mulch_enabled ?? null,
    })),
  };
  return catalogueFixture({ catalogueAdmin: isAdmin, references, catalogue, writes: [], removals: [] });
}

async function open(Component, props, data) {
  globalThis.__fixture = referenceFixture(data);
  setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(inWorkspace({ WorkspaceNavigationProvider }, createElement(Component, props))));
}

test('readers browse cultivar guidance without management controls; admin errors preserve overrides', async () => {
  const data = {
    ...empty(),
    crops: [{ id: 'melon', name: 'Watermelon' }],
    plant_cultivars: [
      {
        id: 'crimson',
        name: 'Crimson Sweet',
        crop_id: 'melon',
        version: 1,
        notes: '',
        plant_spacing_cm: 120,
        row_spacing_cm: null,
        border_distance_cm: null,
        living_mulch_enabled: null,
      },
    ],
  };
  await open(ReferenceCataloguePanel, { section: 'plant_cultivars' }, data);
  assert.match(document.body.textContent, /Crimson Sweet/);
  assert.equal(button('Add cultivar'), undefined);
  assert.equal(button('Edit'), undefined);
  assert.equal(button('Remove'), undefined);
  await unmount();
  await open(CultivarSection, {}, { ...data, isAdmin: true });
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
    crops: [{ id: 'tomato', name: 'Tomato' }],
    plant_cultivars: [{ id: 'datterini', name: 'Datterini', crop_id: 'tomato', version: 4, notes: '' }],
    calendar_profiles: [{ id: 'italy', name: 'Italy', code: 'italy', notes: '' }],
  };
  await open(ReferenceCataloguePanel, { section: 'plant_cultivars' }, data);
  await click('Remove');
  assert.match(document.querySelector('dialog').textContent, /Remove Tomato · Datterini\?/);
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
  await open(ReferenceCataloguePanel, { section: 'calendar_profiles' }, data);
  assert.ok(button('Edit'));
  assert.equal(button('Remove'), undefined);
});

test('garden creation requires a region, retains an optional city and saves without a lookup', async () => {
  const created = [];
  await open(CreateFormWithSave, { onCreate: async (document) => created.push(document) }, {});
  await change('new-garden-name', 'Garden');
  await change('new-garden-width', '1');
  await change('new-garden-length', '1');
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

// Leaves the field as pressing elsewhere does: what it says waits for the end of the press.
const leaveField = (id) =>
  act(async () => {
    document.getElementById(id).focus();
    document.getElementById(id).blur();
    await new Promise((done) => setTimeout(done));
  });

test('a side of a new garden is rounded on leaving its field, which says so', async () => {
  const created = [];
  await open(CreateFormWithSave, { onCreate: async (document) => created.push(document) }, {});
  const width = () => document.getElementById('new-garden-width');
  await change('new-garden-unit', 'cm');
  await change('new-garden-width', '83');
  assert.doesNotMatch(document.body.textContent, /rounded/);
  await leaveField('new-garden-width');
  assert.equal(width().value, '85');
  assert.match(document.body.textContent, /Width rounded to 85 cm\./);
  await change('new-garden-width', '86');
  assert.doesNotMatch(document.body.textContent, /rounded/, 'it goes when the side is typed again');
  await change('new-garden-width', '90');
  await leaveField('new-garden-width');
  assert.doesNotMatch(document.body.textContent, /rounded/, 'a side on the step is as typed');
  await change('new-garden-width', '3');
  await leaveField('new-garden-width');
  assert.equal(width().value, '3', 'a side that cannot be stays for its error');
});

// The form of a new garden: answers what it created, its width field and what the label of a field says.
async function newGardenForm() {
  const created = [];
  await open(CreateFormWithSave, { onCreate: async (document) => created.push(document) }, {});
  return {
    created,
    width: () => document.getElementById('new-garden-width'),
    labelOf: (id) => document.querySelector(`label[for="${id}"]`).textContent.replace(/\s+/g, ' ').trim(),
  };
}

test('a new garden is measured in metres, with centimetres to choose instead', async () => {
  const { labelOf } = await newGardenForm();
  const choices = () => [...document.getElementById('new-garden-unit').options].map((option) => option.textContent);
  assert.match(labelOf('new-garden-width'), /^Width \(m\)/);
  assert.match(labelOf('new-garden-length'), /^Length \(m\)/);
  assert.equal(labelOf('new-garden-unit').startsWith('Unit'), true);
  assert.deepEqual(choices(), ['Metres (m)', 'Centimetres (cm)']);
});

test('a width typed in metres is rounded on leaving its field, which says so in metres', async () => {
  const { width } = await newGardenForm();
  await change('new-garden-width', '12.53');
  assert.equal(width().value, '12.53', 'the text stays as typed');
  await leaveField('new-garden-width');
  assert.equal(width().value, '12.55');
  assert.match(document.body.textContent, /Width rounded to 12\.55 m\./);
});

test('choosing another unit converts the sides typed, renames their fields and leaves an empty side empty', async () => {
  const { width, labelOf } = await newGardenForm();
  await change('new-garden-width', '12.55');
  await change('new-garden-unit', 'cm');
  assert.equal(width().value, '1255');
  assert.equal(document.getElementById('new-garden-length').value, '');
  assert.match(labelOf('new-garden-width'), /^Width \(cm\)/);
  await change('new-garden-length', '830');
  await change('new-garden-unit', 'm');
  assert.equal(document.getElementById('new-garden-length').value, '8.3');
});

test('a garden whose sides were typed in either unit is created with them in centimetres', async () => {
  const { created } = await newGardenForm();
  await change('new-garden-width', '12.55');
  await change('new-garden-unit', 'cm');
  await change('new-garden-length', '830');
  await change('new-garden-unit', 'm');
  await change('new-garden-name', 'Garden');
  await change('garden-location-region', 'IT-25');
  await click('Create garden');
  assert.deepEqual(created[0].dimensions, { widthCm: 1255, lengthCm: 830 });
});

test('Create garden shows each error under its field and focuses the first of them', async () => {
  const created = [];
  await open(CreateFormWithSave, { onCreate: async (document) => created.push(document) }, {});
  // A name of spaces passes the browser's own check; only the form refuses it.
  await change('new-garden-name', '   ');
  await change('new-garden-width', '1');
  await change('new-garden-length', '0.03');
  await click('Create garden');
  assert.equal(created.length, 0);
  const described = (id) =>
    (document.getElementById(id).getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter(Boolean)
      .map((note) => document.getElementById(note).textContent);
  assert.deepEqual(described('new-garden-name'), ['Enter a garden name of 1 to 100 characters.']);
  assert.deepEqual(described('new-garden-width'), []);
  assert.deepEqual(described('new-garden-length'), ['Enter at least 5 cm.']);
  assert.deepEqual(described('garden-location-region'), ['Choose a supported garden region.']);
  assert.equal(document.getElementById('new-garden-width').hasAttribute('aria-invalid'), false);
  assert.equal(document.activeElement, document.getElementById('new-garden-name'));
  // A corrected field loses its error at the next press, and focus goes to the first still wrong.
  await change('new-garden-name', 'Garden');
  await click('Create garden');
  assert.deepEqual(described('new-garden-name'), []);
  assert.equal(document.activeElement, document.getElementById('new-garden-length'));
});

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

// The regions the region field offers, in order, without its "Choose a region".
const offered = () =>
  [...document.getElementById('garden-location-region').options].map((option) => option.value).filter(Boolean);

// Opens `Component` where only `covered` regions have a planting calendar, and waits for that to be read.
async function openCovering(covered, Component, props) {
  await open(Component, props, {});
  globalThis.__fixture.uncoveredRegions = allRegions.filter((region) => !covered.includes(region));
  await act(async () => {
    await readAgain();
    await tick();
  });
}

test('only the regions with a planting calendar are offered for a new garden', async () => {
  const created = [];
  await openCovering(['IT-21', 'IT-25'], CreateFormWithSave, { onCreate: async (document) => created.push(document) });
  assert.deepEqual(offered(), ['IT-21', 'IT-25']);
  await change('new-garden-name', 'Garden');
  await change('new-garden-width', '1');
  await change('new-garden-length', '1');
  await change('garden-location-region', 'IT-25');
  await click('Create garden');
  assert.equal(created[0].location.regionCode, 'IT-25');
});

test('a garden whose region lost its planting calendar keeps that region on offer', async () => {
  const location = { displayName: 'Toscana', countryCode: 'IT', regionCode: 'IT-52' };
  const saved = [];
  await openCovering(['IT-25'], GardenLocationForm, {
    initial: location,
    onSave: async (value) => saved.push(value),
  });
  assert.deepEqual(offered(), ['IT-25', 'IT-52']);
  assert.equal(document.getElementById('garden-location-region').value, 'IT-52');
  await click('Save location');
  assert.deepEqual(saved, [location]);
});

test('a region the database refuses is named as the reason', async () => {
  const refused = toDataError(
    { message: 'Choose a supported garden region', code: '23514' },
    gardenErrors.gardenLocationTexts,
  );
  await open(CreateFormWithSave, { onCreate: async () => Promise.reject(refused) }, {});
  await change('new-garden-name', 'Garden');
  await change('new-garden-width', '1');
  await change('new-garden-length', '1');
  await change('garden-location-region', 'IT-25');
  await click('Create garden');
  assert.match(
    document.querySelector('[role="alert"]').textContent,
    /This region has no planting calendar yet\. Choose another region\./,
  );
  assert.doesNotMatch(document.body.textContent, /layout, planting or mulch plan is invalid/);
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
    plant_families: [{ id: 'mallow', name: 'Mallow family', version: 1 }],
    crops: [{ id: 'okra', name: 'Okra', family_id: 'mallow', version: 1 }],
    plant_cultivars: [{ id: 'okra-variety', name: 'Okra variety', crop_id: 'okra', version: 1 }],
    plant_guidance: [
      { id: 'care', crop_id: 'okra', cultivar_id: null, watering_notes: 'Water regularly.', version: 1 },
      {
        id: 'own-care',
        crop_id: 'okra',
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
        crop_id: 'okra',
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
    translations: [
      ['plant_families', 'mallow', 'name', 'Famiglia delle malve'],
      ['crops', 'okra', 'name', 'Gombo'],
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
  globalThis.__fixture.translations = translations;
  setRoot(createRoot(document.getElementById('root')));
  const render = (locale, Component = CultivarSection, key = 'catalogue') =>
    act(async () =>
      root.render(
        createElement(
          I18nProvider,
          { locale },
          inWorkspace({ WorkspaceNavigationProvider }, createElement(Component, { key, section: 'plant_cultivars' })),
        ),
      ),
    );
  await render('it');
  assert.match(document.body.textContent, /Varietà di gombo/);
  const openVariety = document.querySelector('[data-detail-entry="okra-variety"]');
  await act(async () => openVariety.click());
  assert.match(document.body.textContent, /Varietà · Gombo/);
  assert.match(document.body.textContent, /Annaffiare regolarmente\. Ereditato/);
  assert.match(document.body.textContent, /Seminare in un semenzaio riscaldato\./);
  await render('en');
  assert.match(document.body.textContent, /Cultivar · Okra/);
  assert.match(document.body.textContent, /Water regularly\. Inherited/);
  assert.match(document.body.textContent, /Start in a heated seedbed\./);

  await render('it', SeasonalGuidance, 'seasonal');
  assert.match(document.body.textContent, /Seminare in un semenzaio riscaldato\./);
  await render('en', SeasonalGuidance, 'seasonal');
  assert.match(document.body.textContent, /Start in a heated seedbed\./);

  // The person becomes an administrator.
  globalThis.__fixture.catalogueAdmin = true;
  await readAgain();
  await render('it', CultivarSection, 'admin-preview');
  await act(async () => document.querySelector('[data-detail-entry="okra-variety"]').click());
  // An administrator's fields hold the text in their language, with no second copy under them.
  assert.equal(document.getElementById('details-name').value, 'Varietà di gombo');
  const texts = () => [...document.querySelectorAll('textarea')].map((field) => field.value);
  assert.ok(texts().includes('Seminare in un semenzaio riscaldato.'));
  assert.doesNotMatch(document.body.textContent, /In questa sessione|Start in a heated seedbed/);
  await render('en', CultivarSection, 'admin-preview');
  assert.equal(document.getElementById('details-name').value, 'Okra variety');
  assert.ok(texts().includes('Start in a heated seedbed.'));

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
