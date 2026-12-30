import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  alertText,
  button,
  CataloguePage,
  change,
  click,
  createElement,
  currentSection,
  discardChanges,
  entryBack,
  entryTitle,
  fixture,
  goBack,
  I18nProvider,
  navigationFixture,
  open,
  root,
  showCatalogueSection,
  shownAll,
  unmount,
} from '../../support/ui/catalogue.mjs';
import { labelled } from '../../support/ui/dom.mjs';

test('mixture editing validates total weight, preserves failed edits and saves components together', async () => {
  await open(CataloguePage, { onBack: () => {} });
  await showCatalogueSection('seed_mixtures');
  assert.match(document.body.textContent, /Cover mix/);
  await click('Edit');
  await change('mixture-percentage-0', '60');
  await click('Save entry');
  assert.match(document.body.textContent, /must total 100%/);
  assert.equal(globalThis.__fixture.writes.length, 0);
  await click('Add component');
  await change('mixture-crop-1', 'crop');
  await change('mixture-percentage-1', '40');
  globalThis.__fixture.saveError = '40001';
  await click('Save entry');
  assert.match(document.body.textContent, /changed/);
  assert.equal(document.getElementById('mixture-percentage-0').value, '60');
  globalThis.__fixture.saveError = null;
  await click('Save entry');
  const saved = globalThis.__fixture.writes.at(-1);
  assert.equal(saved.table, 'seed_mixtures');
  assert.equal(saved.current.version, 3);
  assert.deepEqual(saved.details.components, [
    { cropId: 'crop', cultivarId: 'cultivar', percentage: 60 },
    { cropId: 'crop', cultivarId: null, percentage: 40 },
  ]);
});

test('all fields edit directly and one Save submits the complete crop draft; failures preserve it', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack: () => {} }, data);
  await showCatalogueSection('plants');
  await click(globalThis.__fixture.catalogueAdmin ? 'Edit' : 'View');
  assert.equal(document.querySelectorAll('form').length, 1);
  assert.equal(document.querySelectorAll('button[type="submit"]').length, 1);
  assert.equal(button('Save').disabled, true);
  assert.equal(button('Edit'), undefined);
  assert.equal(button('Edit details'), undefined);
  assert.equal(document.querySelectorAll('h4').length, 7);
  await change('details-name', 'Better melon');
  await change('care-feed_in_planting_hole', 'false');
  await change('depth-seed-depth_cm', '3');
  await change('depth-seed-notes', 'Shallow sowing');
  await change('companion_rules-companion-add', 'crop:crop');
  data.saveError = '40001';
  await click('Save');
  assert.match(document.body.textContent, /changed/);
  assert.equal(document.getElementById('details-name').value, 'Better melon');
  assert.equal(document.getElementById('depth-seed-depth_cm').value, '3');

  assert.equal(data.writes.length, 0);
  data.saveError = null;
  await click('Save');
  assert.equal(data.writes.length, 1);
  const saved = data.writes[0];
  assert.equal(saved.table, 'crop_editor');
  assert.equal(saved.details.name, 'Better melon');
  assert.equal(saved.changes.find((row) => row.table === 'plant_guidance').details.feed_in_planting_hole, false);
  assert.equal(saved.changes.find((row) => row.table === 'plant_depths').details.depth_cm, 3);
  assert.equal(saved.changes.find((row) => row.table === 'companion_rules').details.crop_a_id, 'crop');
  assert.equal(button('Save').disabled, true);
  assert.match(document.body.textContent, /All changes saved/);
});

test('cultivar edits preserve inheritance and save care, depths, rotation and calendar overrides together', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack: () => {} }, data);
  await showCatalogueSection('plant_cultivars');
  await click('Edit');
  assert.equal(document.getElementById('care-sun_requirement').value, '');
  assert.equal(document.getElementById('details-notes').placeholder, '');
  assert.equal(document.getElementById('depth-seed-depth_cm').getAttribute('aria-label'), 'Seed Depth (cm)');
  assert.match(document.getElementById('care-sun_requirement').textContent, /Use crop default: Full sun/);
  assert.equal(document.getElementById('depth-seed-depth_cm').placeholder, 'Inherited: 2');
  await change('care-feed_in_planting_hole', 'false');
  await change('depth-seed-depth_cm', '4');
  await change('rotation_rules-favourable_after-add', 'crop:crop');
  assert.match(document.getElementById('crop-rotation-heading').closest('section').textContent, /Unsaved override/);
  await change('calendar-entry-window-0-start_month', '5');
  await click('Save');
  assert.equal(data.writes.length, 1);
  const saved = data.writes[0];
  assert.equal(saved.cultivarId, 'cultivar');
  assert.deepEqual(
    saved.changes.map((row) => row.table),
    ['plant_guidance', 'plant_depths', 'rotation_rules', 'plant_calendar_entries'],
  );
  assert.equal(saved.changes[0].details.sun_requirement, null);
  assert.equal(saved.changes[0].details.feed_in_planting_hole, false);
  assert.equal(saved.changes[1].id, null);
  assert.equal(saved.changes[1].details.cultivar_id, 'cultivar');
  assert.equal(saved.changes[2].details.current_cultivar_id, 'cultivar');
  assert.equal(saved.changes[2].details.current_family_id, null);
  assert.deepEqual(saved.changes[3].windows, [{ start_month: 5, end_month: 6 }]);
  assert.equal(saved.changes[3].id, null);
});

test('discard restores the entire draft and pending saves block duplicate requests and navigation', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack: () => {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
  await change('details-name', 'Discard me');
  await change('companion_rules-companion-add', 'crop:crop');
  await discardChanges();
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
  assert.equal(button('Save').disabled, true);
  await change('details-name', 'Keep me');
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  data.saveWait = () => held;
  await click('Save');
  assert.equal(button('Saving…').disabled, true);
  assert.equal(document.getElementById('details-name').disabled, true);
  assert.equal(button('Discard changes').disabled, true);
  // Pressed all the same, as a second tap would: nothing more is sent.
  await act(async () => button('Saving…').click());
  await act(async () => release());
  assert.equal(data.writes.length, 1);
  assert.equal(data.writes[0].details.name, 'Keep me');
});

test('crop saves preserve the mounted form, scroll and current revisions across repeated saves', async () => {
  const data = fixture();
  data.afterCropSave = (draft) => {
    const crop = data.catalogue.crops[0];
    crop.name = draft.details.name;
  };
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
  const form = document.querySelector('form'),
    field = document.getElementById('details-name');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 420;
  await change('details-name', 'First save');
  await click('Save');
  assert.equal(document.querySelector('form'), form);
  assert.equal(document.getElementById('details-name'), field);
  assert.equal(scroller.scrollTop, 420);
  assert.equal(field.value, 'First save');
  await change('details-name', 'Second save');
  await click('Save');
  assert.equal(data.writes[1].version, 2);
  assert.equal(data.writes[1].cropVersion, 2);
  assert.equal(button('Save').disabled, true);
});

test('committed crop refresh failures keep the draft and retry only the read', async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceLoadError = true;
  };
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
  await change('details-name', 'Saved draft');
  await click('Save');
  assert.match(document.body.textContent, /Saved, but the catalogue could not be read again/);
  assert.equal(document.getElementById('details-name').value, 'Saved draft');
  assert.equal(button('Save').disabled, true);
  assert.equal(data.writes.length, 1);
  data.referenceLoadError = false;
  await click('Refresh saved entry');
  assert.equal(data.writes.length, 1);
  assert.equal(button('Save').disabled, true);
});

test('a seed mixture stays open after a save, and its next save names the version the first made', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('seed_mixtures');
  await click('Edit');
  await change('mixture-name', 'Saved mix');
  await click('Save entry');
  assert.equal(document.getElementById('mixture-name').value, 'Saved mix');
  await change('mixture-notes', 'Second save');
  await click('Save entry');
  assert.deepEqual(
    data.writes.map((write) => write.current.version),
    [3, 4],
  );
  assert.equal(document.getElementById('mixture-notes').value, 'Second save');
  assert.match(document.body.textContent, /Catalogue saved\./);
});

test('configuration saves remain open and use the returned revision', async () => {
  await open(CataloguePage, { onBack() {} });
  await showCatalogueSection('mulch_categories');
  await click('Edit');
  await change('reference-name', 'Organic mulch');
  await click('Save entry');
  const form = document.querySelector('form');
  await change('reference-name', 'Organic materials');
  await click('Save entry');
  assert.equal(document.querySelector('form'), form);
  assert.equal(globalThis.__fixture.writes.at(-1).current.version, 2);
  await goBack();
  assert.equal(button('Stay'), undefined);
});

async function chooseCataloguePhoto() {
  const input = [...document.querySelectorAll('input[type="file"]:not([capture])')].find(
    (item) => !item.closest('section[hidden]'),
  );
  assert.ok(input);
  await act(async () => {
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['test image'], 'garden.png', { type: 'image/png' })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.ok([...document.querySelectorAll('form img')].some((item) => !item.closest('section[hidden]')));
}

test('cultivar photos can be set on creation and replaced or removed in the cultivar editor', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await click('Add cultivar');
  assert.equal(entryTitle(), 'Add cultivar', 'the section named above the form is not named again');
  await change('reference-crop_id', 'crop');
  await change('reference-name', 'New cultivar');
  await chooseCataloguePhoto();
  await click('Save entry');
  assert.match(data.writes.at(-1).details.photo_path, /^catalogue\//);
  assert.equal(entryTitle(), 'New cultivar');

  await goBack();
  const edit = document.querySelector('[data-detail-entry="cultivar"]');
  await act(async () => edit.click());
  await chooseCataloguePhoto();
  await click('Save');
  assert.match(data.writes.at(-1).photoPath, /^catalogue\//);
  await click('Remove photo');
  await click('Save');
  assert.equal(data.writes.at(-1).photoPath, null);
  assert.deepEqual(
    data.photos.map((photo) => photo.type),
    ['image/webp', 'image/webp'],
  );
});

test('product creation and editing support photos and readers have preview-only access', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await click('Products');
  await click('Add product');
  await change('ground-name', 'New product');
  await change('ground-category', 'products-organic');
  await chooseCataloguePhoto();
  await click('Save entry');
  assert.match(data.writes.at(-1).details.photo_path, /^catalogue\//);
  const firstPath = data.writes.at(-1).details.photo_path;
  await chooseCataloguePhoto();
  await click('Save entry');
  assert.notEqual(data.writes.at(-1).details.photo_path, firstPath);
  await unmount();
  data.catalogueAdmin = false;
  await open(CataloguePage, { onBack() {} }, data);
  await click('Products');
  await click('View New product');
  assert.ok(shownAll('img').length);
  assert.equal(button('Take photo'), undefined);
  assert.equal(button('Remove photo'), undefined);
});

// The product Compost tea, open in its form.
async function openCompostTea() {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await click('Products');
  await click('Edit Compost tea');
  return data;
}

// The same form with a new name typed, and its save refused as the product was changed by someone else.
async function refusedRename() {
  const data = await openCompostTea();
  await change('ground-name', 'Nettle tea');
  data.saveError = '40001';
  await click('Save entry');
  return data;
}

test('a product changed by someone else is not saved: the form says so and keeps what was typed', async () => {
  const data = await refusedRename();
  assert.match(alertText(), /This entry changed or you can no longer edit it/);
  assert.equal(document.getElementById('ground-name').value, 'Nettle tea');
  assert.equal(data.writes.length, 0);
});

test('a product’s save pressed again after a refusal saves what was typed, and the refusal goes', async () => {
  const data = await refusedRename();
  data.saveError = null;
  await click('Save entry');
  assert.equal(alertText(), '');
  assert.equal(data.writes.at(-1).details.name, 'Nettle tea');
});

test('a product with unsaved changes cannot be archived', async () => {
  await openCompostTea();
  assert.equal(button('Archive').disabled, false);
  await change('ground-name', 'Nettle tea');
  assert.equal(button('Archive').disabled, true);
});

test('the archive of a product changed by someone else is refused in the words of a refused save, and the product stays', async () => {
  const data = await openCompostTea();
  data.saveError = '40001';
  await click('Archive');
  assert.match(alertText(), /This entry changed or you can no longer edit it/);
  assert.ok(button('Archive'), 'the product is not archived');
  assert.equal(button('Restore'), undefined);
  assert.equal(data.writes.length, 0);
});

// The cultivar Crimson Sweet as a reader reaches it from its family: the family from its list, the crop from the family, the cultivar from the crop.
async function readCultivarFromFamily() {
  await open(CataloguePage, { onBack() {} }, navigationFixture(false));
  await click('View Cucurbitaceae');
  await click('Open crop Watermelon');
  await click('Open cultivar Crimson Sweet');
}

test('a reader’s family page opens the crops of the family alone', async () => {
  await open(CataloguePage, { onBack() {} }, navigationFixture(false));
  await click('View Cucurbitaceae');
  assert.ok(button('Open crop Watermelon'));
  assert.ok(button('Open crop Melon'));
  assert.equal(button('Open crop Tomato'), undefined);
});

test('a reader’s crop page opens its family and its cultivars', async () => {
  await open(CataloguePage, { onBack() {} }, navigationFixture(false));
  await click('View Cucurbitaceae');
  await click('Open crop Watermelon');
  assert.equal(entryTitle(), 'Watermelon');
  assert.ok(button('Open family Cucurbitaceae'));
  assert.ok(button('Open cultivar Crimson Sweet'));
});

test('a reader’s cultivar page opens its crop and its family', async () => {
  await readCultivarFromFamily();
  assert.equal(entryTitle(), 'Crimson Sweet');
  assert.ok(button('Open crop Watermelon'));
  assert.ok(button('Open family Cucurbitaceae'));
});

test('the section shown follows the entry opened from another', async () => {
  await open(CataloguePage, { onBack() {} }, navigationFixture(false));
  await click('View Cucurbitaceae');
  assert.equal(currentSection(), 'Families');
  await click('Open crop Watermelon');
  assert.equal(currentSection(), 'Crops');
  await click('Open cultivar Crimson Sweet');
  assert.equal(currentSection(), 'Cultivars');
  await click('Open crop Watermelon');
  await click('Open family Cucurbitaceae');
  assert.equal(entryTitle(), 'Cucurbitaceae');
  assert.equal(currentSection(), 'Families');
});

test('a cultivar opened from its crop has the other cultivars beside it', async () => {
  await readCultivarFromFamily();
  await click('Next');
  assert.equal(entryTitle(), 'Sugar Baby');
  assert.equal(button('Next').disabled, true);
});

test('a reader who follows the links from entry to entry is offered no save and writes nothing', async () => {
  await readCultivarFromFamily();
  await click('Open crop Watermelon');
  await click('Open family Cucurbitaceae');
  assert.equal(document.querySelector('button[type="submit"]'), null);
  assert.equal(globalThis.__fixture.writes.length, 0);
});

test('Previous and Next follow the filtered crop sequence and restore list search, scroll and focus', async () => {
  await open(CataloguePage, { onBack() {} }, navigationFixture());
  await showCatalogueSection('plants');
  await change('catalogue-search', 'melon');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 315;
  button('Edit Melon').focus();
  await click('Edit Melon');
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, false);
  await click('Next');
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
  assert.equal(button('Next').disabled, true);
  await click('Previous');
  assert.equal(document.getElementById('details-name').value, 'Melon');
  await goBack();
  assert.equal(document.getElementById('catalogue-search').value, 'melon');
  assert.equal(scroller.scrollTop, 315);
  assert.ok(document.activeElement === button('Edit Melon'), 'focus returns to the originating crop action');
  assert.equal(button('Edit Tomato'), undefined);
});

test('translated catalogue order and detail navigation use the displayed names', async () => {
  const data = navigationFixture(false);
  const translations = {
    entries: [],
    translations: [
      {
        entity: 'crops',
        entry_id: 'crop',
        locale: 'it',
        source_version: 1,
        version: 1,
        fields: { name: 'Anguria' },
      },
      {
        entity: 'crops',
        entry_id: 'melon',
        locale: 'it',
        source_version: 1,
        version: 1,
        fields: { name: 'Zucchetta' },
      },
    ],
  };
  function LocalizedCatalogue({ locale }) {
    return createElement(I18nProvider, { locale }, createElement(CataloguePage, { onBack() {} }));
  }
  await open(LocalizedCatalogue, { locale: 'en' }, { ...data, translations });
  await showCatalogueSection('plants');
  const order = () =>
    [...document.querySelectorAll('[data-detail-entry]')]
      .filter((item) => !item.closest('[hidden]'))
      .map((item) => item.dataset.detailEntry);
  assert.deepEqual(order(), ['melon', 'tomato', 'crop']);
  await act(async () => root.render(createElement(LocalizedCatalogue, { locale: 'it' })));
  assert.deepEqual(order(), ['crop', 'tomato', 'melon']);
  await act(async () => document.querySelector('[data-detail-entry="crop"]').click());
  assert.equal(entryTitle(), 'Anguria');
  await click('Successiva');
  assert.equal(entryTitle(), 'Tomato');
  await click('Successiva');
  assert.equal(entryTitle(), 'Zucchetta');
});

test('detail navigation guards dirty forms and saves or discards before changing entries', async () => {
  const data = navigationFixture();
  await open(CataloguePage, { onBack() {} }, data);
  await click('Edit Cucurbitaceae');
  await change('catalogue-entry-name', 'Updated family');
  await click('Next');
  await click('Stay');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Updated family');
  await click('Next');
  await click('Save and leave');
  assert.equal(data.writes.at(-1).details.name, 'Updated family');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Solanaceae');
  await click('Previous');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Updated family');
  await click('Open crop Watermelon');
  await change('details-name', 'Unsaved crop');
  await click('Open cultivar Crimson Sweet');
  await click('Stay');
  assert.equal(document.getElementById('details-name').value, 'Unsaved crop');
  data.saveError = '40001';
  await click('Open family Updated family');
  await click('Save and leave');
  assert.equal(document.getElementById('details-name').value, 'Unsaved crop');
  await click('Stay');
  data.saveError = null;
  await click('Open cultivar Crimson Sweet');
  await click('Discard and leave');
  assert.equal(document.getElementById('details-name').value, 'Crimson Sweet');
  assert.equal(button('Save').disabled, true);
});

// The tick of a family's form that notes its green manure.
const manureNote = () => labelled('Note its green manure before its own crops');

test('the tick that notes a family’s green manure is a change the page asks about', async () => {
  await open(CataloguePage, { onBack() {} }, navigationFixture());
  await click('Edit Cucurbitaceae');
  assert.equal(manureNote().checked, false);
  await act(async () => manureNote().click());
  await click('Next');
  await click('Stay');
  assert.equal(manureNote().checked, true, 'the tick stays as it was set');
});

test('Save and leave saves the tick with its family, the family beside it showing its own', async () => {
  const data = navigationFixture();
  await open(CataloguePage, { onBack() {} }, data);
  await click('Edit Cucurbitaceae');
  await act(async () => manureNote().click());
  await click('Next');
  await click('Save and leave');
  const { details, current } = data.writes.at(-1);
  assert.deepEqual([current.name, details.name, details.greenManureNote], ['Cucurbitaceae', 'Cucurbitaceae', true]);
  assert.equal(manureNote().checked, false, 'the next family has its own tick');
  await click('Previous');
  assert.equal(manureNote().checked, true);
});

// The one cultivar a search of the cultivars for Sugar finds, opened by a reader.
async function readCultivarFromSearch() {
  await open(CataloguePage, { onBack() {} }, navigationFixture(false));
  await showCatalogueSection('plant_cultivars');
  await change('reference-search', 'Sugar');
  await click('View');
}

test('the search of the cultivar list decides which cultivars stand beside the one opened', async () => {
  await readCultivarFromSearch();
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, true);
});

test('Back from a parent link returns to the cultivar and then to the search', async () => {
  await readCultivarFromSearch();
  await click('Open crop Watermelon');
  assert.equal(entryTitle(), 'Watermelon');
  assert.equal(currentSection(), 'Crops');
  await goBack();
  assert.equal(entryTitle(), 'Sugar Baby');
  await goBack();
  assert.equal(currentSection(), 'Cultivars');
  assert.equal(document.getElementById('reference-search').value, 'Sugar');
  assert.match(document.body.textContent, /Sugar Baby/);
});

test('empty relationships and single-entry lists show clear boundaries', async () => {
  const data = fixture(false);
  data.catalogue.cultivars = [];
  await open(CataloguePage, { onBack() {} }, data);
  await click('View');
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, true);
  await click('Open crop Watermelon');
  assert.match(document.body.textContent, /No cultivars of this crop yet/);
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, true);
});

function mulchNavigationFixture(admin = true) {
  const data = fixture(admin);
  data.mulchCatalogue.categories.push(
    { id: 'synthetic', code: 'synthetic', name: 'Synthetic mulch', version: 1 },
    { id: 'living', code: 'living', name: 'Living mulch', version: 1 },
  );
  data.mulchCatalogue.types.push(
    { id: 'hay', name: 'Hay', notes: '', version: 2, categoryId: 'category' },
    { id: 'canvas', name: 'Canvas', notes: '', version: 1, categoryId: 'synthetic' },
    {
      id: 'living:crop:basil',
      name: 'Basil',
      notes: '',
      version: 1,
      categoryId: 'living',
      categoryCode: 'living',
      cropId: 'crop',
    },
  );
  return data;
}

test('mulch detail navigation follows the filtered category and restores search, scroll and focus', async () => {
  const data = mulchNavigationFixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('materials');
  await change('mulch-catalogue-search', 'a');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 260;
  button('Edit Hay').focus();
  await click('Edit Hay');
  assert.equal(button('Previous').disabled, true);
  assert.equal(button('Next').disabled, false);
  await change('mulch-type-notes', 'Saved before navigation');
  await click('Next');
  await click('Stay');
  assert.equal(document.getElementById('mulch-type-notes').value, 'Saved before navigation');
  data.saveError = '40001';
  await click('Next');
  await click('Save and leave');
  assert.equal(document.getElementById('mulch-type-name').value, 'Hay');
  await click('Stay');
  data.saveError = null;
  await click('Next');
  await click('Save and leave');
  assert.equal(document.getElementById('mulch-type-name').value, 'Straw');
  assert.equal(button('Next').disabled, true);
  await click('Previous');
  assert.equal(document.getElementById('mulch-type-notes').value, 'Saved before navigation');
  await goBack();
  assert.equal(document.getElementById('mulch-catalogue-search').value, 'a');
  assert.equal(scroller.scrollTop, 260);
  assert.ok(document.activeElement === button('Edit Hay'), 'focus returns to the material action');
  assert.equal(data.writes.at(-1).current.id, 'hay');
  assert.equal(document.querySelector('section[aria-label="Living mulch"] button[aria-label^="Remove"]'), null);
  assert.equal(document.querySelector('section[aria-label="Living mulch"] button[aria-label^="Edit"]'), null);
});

test('read-only mulch details share plant navigation without editing or living-material management actions', async () => {
  const data = mulchNavigationFixture(false);
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('materials');
  await click('View Hay');
  await click('Next');
  assert.equal(entryTitle(), 'Straw');
  assert.equal(document.querySelector('button[type="submit"]'), null);
  await goBack();
  assert.equal(document.querySelector('section[aria-label="Living mulch"] button[aria-label^="Remove"]'), null);
  assert.equal(document.querySelector('section[aria-label="Living mulch"] button[aria-label^="Edit"]'), null);
  assert.equal(data.writes.length, 0);
});

test('mulch sibling controls are disabled during save and Discard navigation resets the form', async () => {
  const data = mulchNavigationFixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('materials');
  await click('Edit Hay');
  await change('mulch-type-name', 'Unsaved name');
  await click('Next');
  await click('Discard and leave');
  assert.equal(document.getElementById('mulch-type-name').value, 'Straw');
  await change('mulch-type-notes', 'Pending note');
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  data.saveWait = () => held;
  await click('Save mulch type');
  assert.equal(button('Previous').matches(':disabled'), true);
  await act(async () => release());
  await click('Previous');
  assert.equal(document.getElementById('mulch-type-name').value, 'Hay');
});

function livingLinkFixture(admin = true) {
  const data = fixture(admin);
  data.catalogue.crops[0].livingMulchEnabled = true;
  // The living choices are built from the plants that allow it: the crop, and its cultivar that inherits.
  data.mulchCatalogue.categories.push({ id: 'living', name: 'Living mulch', code: 'living', version: 1 });
  return data;
}

test('living mulch opens the matching crop and cultivar with read-only access and restores list context', async () => {
  const data = livingLinkFixture(false);
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('materials');
  await change('mulch-catalogue-search', 'Watermelon');
  const scroller = document.querySelector('[data-page-scroll]');
  scroller.scrollTop = 240;
  button('Open crop Watermelon').focus();
  await click('Open crop Watermelon');
  assert.equal(entryTitle(), 'Watermelon');
  assert.equal(currentSection(), 'Crops', 'the plant shows in the section of its kind');
  assert.equal(entryBack().textContent, 'List of mulch materials');
  assert.ok(button('List of crops'), 'Back leads to the materials, so the crops have their own button');
  assert.equal(button('Save'), undefined);
  assert.equal(shownAll('form').length, 0);
  await click('Next');
  assert.equal(entryTitle(), 'Crimson Sweet');
  assert.equal(currentSection(), 'Cultivars');
  await goBack();
  assert.equal(currentSection(), 'Mulch materials');
  assert.equal(document.getElementById('mulch-catalogue-search').value, 'Watermelon');
  assert.equal(scroller.scrollTop, 240);
  assert.ok(document.activeElement === button('Open crop Watermelon'));
  await click('Open cultivar Watermelon · Crimson Sweet');
  assert.equal(entryTitle(), 'Crimson Sweet');
  await goBack();
  const living = document.querySelector('section[aria-label="Living mulch"]');
  assert.equal(
    [...living.querySelectorAll('button')].filter((item) => ['Edit', 'Remove'].includes(item.textContent.trim()))
      .length,
    0,
  );
  assert.equal(data.writes.length, 0);
});

test('the mulch materials offer a living crop the list shows after it read the plants again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-17T10:00:00Z') });
  const data = livingLinkFixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  // Half an hour on, the mulch materials are read, while the plants are still trusted.
  t.mock.timers.tick(30 * 60_000);
  await showCatalogueSection('materials');
  // Another administrator adds a crop that allows living mulch; over an hour after their read,
  // the seed mixtures read the plants again.
  data.catalogue.crops.push({ ...data.catalogue.crops[0], id: 'clover', name: 'Clover' });
  t.mock.timers.tick(31 * 60_000);
  await showCatalogueSection('seed_mixtures');
  await showCatalogueSection('plants');
  assert.ok(button('Edit Clover'));
  await showCatalogueSection('materials');
  assert.ok(button('Open crop Clover'));
});

test('living plant navigation guards edits and refreshes the mulch list after disabling eligibility', async () => {
  const data = livingLinkFixture();
  data.afterCropSave = (draft) => {
    const enabled = draft.details.living_mulch_enabled === 'true';
    data.catalogue.crops[0].livingMulchEnabled = enabled;
  };
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('materials');
  await change('mulch-catalogue-search', 'Watermelon');
  button('Open crop Watermelon').focus();
  await click('Open crop Watermelon');
  await change('details-name', 'Unsaved name');
  await goBack();
  await click('Stay');
  assert.equal(document.getElementById('details-name').value, 'Unsaved name');
  await discardChanges();
  await change('details-living_mulch_enabled', 'false');
  data.saveError = '40001';
  await click('Save');
  assert.equal(document.getElementById('details-living_mulch_enabled').value, 'false');
  data.saveError = null;
  await click('Save');
  await goBack();
  assert.equal(document.getElementById('mulch-catalogue-search').value, 'Watermelon');
  assert.equal(button('Open crop Watermelon'), undefined);
  assert.match(document.body.textContent, /No matching living mulch plants/);
  assert.ok(
    document.activeElement === document.getElementById('mulch-catalogue-search'),
    'removed entries return focus to the search field',
  );
  assert.equal(data.writes.at(-1).table, 'crop_editor');
  assert.equal(data.writes.at(-1).details.living_mulch_enabled, false);
});

test('relationships use four plant lists without entry forms or notes; moving and undoing links preserves one Save', async () => {
  const data = fixture();
  data.catalogue.rules = [
    {
      id: 'pair',
      version: 4,
      first: { kind: 'crop', id: 'crop' },
      second: { kind: 'family', id: 'family' },
      relationship: 'companion',
      notes: 'Existing explanation retained in storage',
    },
  ];
  await open(CataloguePage, { onBack: () => {} }, data);
  await showCatalogueSection('plants');
  await click(globalThis.__fixture.catalogueAdmin ? 'Edit' : 'View');
  const companions = document.getElementById('crop-companions-heading').closest('section');
  const rotations = document.getElementById('crop-rotation-heading').closest('section');
  assert.deepEqual(
    [...companions.querySelectorAll('h5 span:first-child')].map((el) => el.textContent),
    ['Suggestions', 'Caution'],
  );
  assert.deepEqual(
    [...rotations.querySelectorAll('h5 span:first-child')].map((el) => el.textContent),
    ['Favourable after', 'Avoid after'],
  );
  assert.equal(companions.querySelector('textarea'), null);
  assert.equal(rotations.querySelector('textarea'), null);
  assert.doesNotMatch(companions.textContent, /Existing explanation/);
  assert.equal(companions.querySelector('[id$="-relationship"]'), null);
  const clickLabel = async (label) => {
    const target = [...document.querySelectorAll('button')].find((el) => el.getAttribute('aria-label') === label);
    assert.ok(target, label);
    await act(async () => target.click());
  };
  await clickLabel('Remove Cucurbitaceae · Family');
  assert.match(companions.textContent, /Undo/);
  await clickLabel('Undo removing Cucurbitaceae · Family');
  assert.equal(button('Save').disabled, true);
  await change('companion_rules-companion-add', 'cultivar:cultivar');
  assert.equal(
    [...document.getElementById('companion_rules-companion-add').options].some(
      (option) => option.value === 'cultivar:cultivar',
    ),
    false,
  );
  await change('companion_rules-caution-add', 'cultivar:cultivar');
  assert.equal(companions.querySelectorAll('li').length, 2);
  assert.match(document.getElementById('companion_rules-caution-heading').parentElement.textContent, /Crimson Sweet/);
  await change('rotation_rules-favourable_after-add', 'crop:crop');
  assert.match(rotations.textContent, /Unsaved override/);
  await clickLabel('Remove Watermelon');
  assert.match(document.getElementById('rotation_rules-avoid_after-heading').parentElement.textContent, /Inherited/);
  await click('Save');
  assert.equal(data.writes.length, 1);
  assert.equal(data.writes[0].changes.length, 1);
  assert.equal(data.writes[0].changes[0].details.relationship, 'caution');
  assert.equal(data.writes[0].changes[0].details.notes, '');
  assert.equal(data.writes[0].changes[0].details.cultivar_b_id, 'cultivar');
});

const rotationGroup = (relationship) => document.getElementById(`rotation_rules-${relationship}-heading`).parentElement;

for (const admin of [true, false])
  for (const section of ['plants', 'plant_cultivars'])
    test(`automatic family is read-only and write-free for ${admin ? 'administrator' : 'reader'} ${section}`, async () => {
      const data = fixture(admin);
      data.references.rotation_rules = [];
      await open(CataloguePage, { onBack() {} }, data);
      await showCatalogueSection(section);
      await click(admin ? 'Edit' : 'View');
      const avoid = rotationGroup('avoid_after'),
        item = [...avoid.querySelectorAll('li')].find((li) => li.textContent.includes('Automatic'));
      assert.ok(item);
      assert.match(item.textContent, /Cucurbitaceae · Family/);
      assert.equal(item.querySelectorAll('button').length, 0);
      assert.equal(avoid.querySelectorAll('li').length, 1);
      if (admin) {
        assert.equal(button('Save').disabled, true);
        assert.ok(
          ![...document.getElementById('rotation_rules-avoid_after-add').options].some(
            (option) => option.value === 'family:family',
          ),
        );
        assert.ok(
          [...document.getElementById('rotation_rules-favourable_after-add').options].some(
            (option) => option.value === 'family:family',
          ),
        );
      }
      await goBack();
      assert.equal(document.querySelector('dialog'), null);
      assert.equal(data.writes.length, 0);
    });

test('own-family exceptions replace the fallback and removing an unsaved exception restores it without dirtying the form', async () => {
  const data = fixture();
  data.references.rotation_rules = [];
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
  await change('rotation_rules-favourable_after-add', 'family:family');
  assert.match(rotationGroup('favourable_after').textContent, /Cucurbitaceae.*Exception to the automatic family rule/);
  assert.equal(rotationGroup('avoid_after').querySelectorAll('li').length, 0);
  await click('Remove Cucurbitaceae · Family');
  assert.match(rotationGroup('avoid_after').textContent, /Automatic/);
  assert.equal(button('Save').disabled, true);
  assert.equal(data.writes.length, 0);
  await change('rotation_rules-favourable_after-add', 'family:family');
  data.afterCropSave = () => {
    data.references.rotation_rules = [
      {
        id: 'exception',
        version: 1,
        current_crop_id: 'crop',
        previous_family_id: 'family',
        relationship: 'favourable_after',
        notes: '',
      },
    ];
  };
  await click('Save');
  assert.equal(data.writes.length, 1);
  const changes = data.writes[0].changes;
  assert.equal(changes.length, 1);
  assert.equal(changes[0].table, 'rotation_rules');
  assert.equal(changes[0].details.relationship, 'favourable_after');
  assert.equal(changes[0].details.previous_family_id, 'family');
  assert.equal(changes[0].details.current_crop_id, 'crop');
  assert.match(rotationGroup('favourable_after').textContent, /Exception to the automatic family rule/);
  assert.equal(button('Save').disabled, true);
});

test('existing own-family rules appear once and deleting a stored exception restores only the calculated fallback', async () => {
  const data = fixture();
  data.references.rotation_rules = [
    {
      id: 'same-family',
      version: 2,
      current_crop_id: 'crop',
      previous_family_id: 'family',
      relationship: 'avoid_after',
      notes: '',
    },
  ];
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
  assert.equal(rotationGroup('avoid_after').querySelectorAll('li').length, 1);
  assert.equal(button('Save').disabled, true);
  await change('rotation_rules-favourable_after-add', 'family:family');
  assert.match(rotationGroup('favourable_after').textContent, /Exception to the automatic family rule/);
  await click('Remove Cucurbitaceae · Family');
  assert.match(rotationGroup('avoid_after').textContent, /Automatic/);
  data.afterCropSave = () => {
    data.references.rotation_rules = [];
  };
  await click('Save');
  assert.equal(data.writes[0].changes.length, 1);
  assert.equal(data.writes[0].changes[0].id, 'same-family');
  assert.equal(data.writes[0].changes[0].remove, true);
  assert.equal(rotationGroup('avoid_after').querySelectorAll('li').length, 1);
});

test('crop and cultivar exceptions retain inherited precedence alongside the automatic family fallback', async () => {
  const data = fixture(false);
  data.references.rotation_rules[0].relationship = 'favourable_after';
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await click('View');
  assert.match(rotationGroup('avoid_after').textContent, /Cucurbitaceae.*Automatic/);
  assert.match(
    rotationGroup('favourable_after').textContent,
    /Watermelon.*Exception to the automatic family rule.*Inherited/,
  );
  assert.equal(data.writes.length, 0);
});

test('automatic family follows draft selection, Discard and saved family changes without generating rotation writes', async () => {
  const data = navigationFixture();
  data.references.rotation_rules = [];
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit Watermelon');
  await change('details-family_id', 'family-other');
  assert.match(rotationGroup('avoid_after').textContent, /Solanaceae.*Automatic/);
  assert.ok(
    [...rotationGroup('avoid_after').querySelectorAll('li')].every(
      (item) => !item.textContent.includes('Cucurbitaceae'),
    ),
  );
  await discardChanges();
  assert.match(rotationGroup('avoid_after').textContent, /Cucurbitaceae.*Automatic/);
  assert.equal(button('Save').disabled, true);
  await change('details-family_id', '');
  assert.equal(rotationGroup('avoid_after').querySelectorAll('li').length, 0);
  await discardChanges();
  await change('details-family_id', 'family-other');
  data.afterCropSave = (draft) => {
    data.catalogue.crops[0].familyId = draft.details.family_id;
    data.catalogue.crops[0].version++;
  };
  await click('Save');
  assert.deepEqual(data.writes[0].changes, []);
  assert.equal(data.writes[0].details.family_id, 'family-other');
  assert.match(rotationGroup('avoid_after').textContent, /Solanaceae.*Automatic/);
  assert.equal(button('Save').disabled, true);
  await goBack();
  await showCatalogueSection('plant_cultivars');
  await click('Edit');
  assert.match(rotationGroup('avoid_after').textContent, /Solanaceae.*Automatic/);
  assert.equal(data.writes.length, 1);
});

test('leaving a cultivar whose photo blocks saving says why and offers no Save', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await act(async () => document.querySelector('[data-detail-entry="cultivar"]').click());
  await change('details-name', 'Renamed cultivar');
  const input = [...document.querySelectorAll('input[type="file"]:not([capture])')].find(
    (item) => !item.closest('section[hidden]'),
  );
  await act(async () => {
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['not an image'], 'notes.txt', { type: 'text/plain' })],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await goBack();
  assert.equal(button('Save and leave').disabled, true);
  assert.match(document.querySelector('dialog[open]').textContent, /photo/i);
});

test('a crop missing from the loaded data opens as unavailable, with Back and no Retry', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-17T10:00:00Z') });
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  // Another administrator removed the crop after the list loaded, over an hour ago: the editor
  // reads the catalogue again and finds it gone.
  data.catalogue.crops = [];
  t.mock.timers.tick(61 * 60_000);
  await click('Edit');
  assert.match(document.body.textContent, /This entry is no longer available/);
  assert.doesNotMatch(document.body.textContent, /Could not reach/);
  assert.equal(button('Refresh catalogue'), undefined);
  assert.equal(button('Retry'), undefined);
  assert.ok(entryBack());
});

test('a crop the list shows after it read the plants again opens in the editor', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-17T10:00:00Z') });
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  // Half an hour on, the editor reads the reference data, while the plants are still trusted.
  t.mock.timers.tick(30 * 60_000);
  await click('Edit');
  await goBack();
  // Another administrator adds a crop; over an hour after their read, the seed mixtures read
  // the plants again.
  data.catalogue.crops.push({ ...data.catalogue.crops[0], id: 'melon', name: 'Melon' });
  t.mock.timers.tick(31 * 60_000);
  await showCatalogueSection('seed_mixtures');
  await showCatalogueSection('plants');
  await click('Edit Melon');
  assert.doesNotMatch(document.body.textContent, /This entry is no longer available/);
  assert.equal(document.getElementById('details-name').value, 'Melon');
});

test("the crop editor's companion list keeps a crop's cultivars together", async () => {
  const data = navigationFixture();
  // The database reads the cultivars by name.
  data.catalogue.cultivars.splice(1, 0, {
    ...data.catalogue.cultivars[0],
    id: 'moneymaker',
    cropId: 'tomato',
    name: 'Moneymaker',
  });
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit Melon');
  const choices = [...document.getElementById('companion_rules-companion-add').options]
    .filter((option) => option.value.startsWith('cultivar'))
    .map((option) => option.textContent);
  assert.deepEqual(choices, ['Tomato · Moneymaker', 'Watermelon · Crimson Sweet', 'Watermelon · Sugar Baby']);
});

test('a crop removed while its save reloads it leaves on Back without a prompt', async () => {
  const data = fixture();
  // Another administrator removes the crop as the save completes.
  data.afterCropSave = () => {
    data.catalogue.crops = [];
  };
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
  await change('details-name', 'Saved draft');
  await click('Save');
  assert.match(document.body.textContent, /This entry is no longer available/);
  await goBack();
  assert.equal(document.querySelector('dialog[open]'), null, 'no leave prompt');
  assert.equal(button('Save and leave'), undefined);
});

test('a photo of the catalogue is described with its entry', async () => {
  const data = fixture();
  data.catalogue.cultivars[0].photoPath = 'catalogue/one';
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await act(async () => document.querySelector('[data-detail-entry="cultivar"]').click());
  const name = document.getElementById('details-name').value;
  assert.equal(document.querySelector('form img').alt, `Photo of ${name}`);
});
