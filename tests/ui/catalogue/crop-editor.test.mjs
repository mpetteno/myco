/*
 * The crop editor as a person meets it: a save whose catalogue cannot be read again counts as
 * saved, the focus goes to the heading once when a crop opens, and a refusal is worded in the
 * language shown.
 */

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
  fixture,
  I18nProvider,
  navigationFixture,
  open,
  root,
  showCatalogueSection,
} from '../../support/ui/catalogue.mjs';

// The catalogue page in the language `locale`, as the app shows it after a switch.
const InLanguage = ({ locale, ...props }) =>
  createElement(I18nProvider, { locale }, createElement(CataloguePage, props));

// Opens the first crop of the fixture's Crops list in its editor.
async function editCrop(data) {
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
}

test('a crop saved while the catalogue cannot be read again counts as saved: Back asks nothing', async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceLoadError = true;
  };
  await editCrop(data);
  await change('details-name', 'Saved draft');
  await click('Save');
  assert.match(document.body.textContent, /Saved, but the catalogue could not be read again/);
  assert.doesNotMatch(document.body.textContent, /Saved successfully, but refresh failed/);
  assert.equal(button('Save').disabled, true);
  await click('Back to catalogue');
  assert.equal(button('Stay'), undefined, 'Back asks nothing');
  assert.equal(document.getElementById('details-name'), null);
});

test('a crop saved while the catalogue cannot be read again says to press the button the editor offers', async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceLoadError = true;
  };
  await editCrop(data);
  await change('details-name', 'Saved draft');
  await click('Save');
  assert.match(alertText(), /Refresh saved entry before saving again/);
  assert.doesNotMatch(document.body.textContent, /Refresh catalogue to see/);
  assert.ok(button('Refresh saved entry'));
});

test('after a crop saved while the catalogue cannot be read again, Refresh saved entry reads it and the next save names its version', async () => {
  const data = fixture();
  data.afterCropSave = (draft) => {
    const crop = data.catalogue.plants[0];
    crop.name = draft.details.name;
    crop.version++;
    data.referenceLoadError = data.writes.length === 1;
  };
  await editCrop(data);
  await change('details-name', 'First save');
  await click('Save');
  assert.equal(button('Save').disabled, true);
  data.referenceLoadError = false;
  await click('Refresh saved entry');
  assert.equal(button('Refresh saved entry'), undefined);
  await change('details-name', 'Second save');
  await click('Save');
  assert.deepEqual(
    data.writes.map((write) => write.version),
    [1, 2],
  );
});

test('opening a crop, and the next one, puts the focus on its heading once', async () => {
  const focused = [];
  const { focus } = window.HTMLElement.prototype;
  window.HTMLElement.prototype.focus = function (...args) {
    if (this.tagName === 'H3') focused.push(this.textContent);
    return focus.apply(this, args);
  };
  try {
    await open(CataloguePage, { onBack() {} }, navigationFixture());
    await showCatalogueSection('plants');
    focused.length = 0;
    await click('Edit Melon');
    assert.deepEqual(focused, ['Melon']);
    // The next crop opens with the catalogue already read: the editor shows at once.
    focused.length = 0;
    await click('Next');
    assert.deepEqual(focused, ['Tomato']);
    assert.equal(document.activeElement.textContent, 'Tomato');
  } finally {
    window.HTMLElement.prototype.focus = focus;
  }
});

test("a crop save's refusal follows a language switch", async () => {
  const data = fixture();
  await open(InLanguage, { locale: 'en', onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
  await change('details-name', 'Refused');
  data.saveError = '42501';
  await click('Save');
  assert.match(alertText(), /Only catalogue administrators can make changes/);
  await act(async () => root.render(createElement(InLanguage, { locale: 'it', onBack() {} })));
  assert.match(alertText(), /Solo gli amministratori del catalogo possono apportare modifiche/);
});

test('a planting depth emptied takes its notes with it', async () => {
  await editCrop(fixture());
  const depth = document.querySelector('input[id$="-depth_cm"]');
  const notes = depth.id.replace('-depth_cm', '-notes');
  await change(notes, 'Shallow');
  await change(depth.id, '');
  assert.equal(document.getElementById(depth.id).value, '', 'the depth stays empty');
  assert.equal(document.getElementById(notes).value, '');
});

// Opens the first cultivar of the fixture in the crop editor.
async function editCultivar(data) {
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  await act(async () => document.querySelector('[data-detail-entry="cultivar"]').click());
}

const unreadPhoto = { todo: 'red: a photo removed and saved while unread stays removed (Stage 6zh review)' };

test(
  'a cultivar photo removed and saved while the catalogue cannot be read again stays removed',
  unreadPhoto,
  async () => {
    const data = fixture();
    data.catalogue.cultivars[0].photoPath = 'catalogue/old';
    data.afterCropSave = () => {
      data.referenceLoadError = true;
    };
    await editCultivar(data);
    await click('Remove photo');
    await click('Save');
    assert.equal(data.writes.at(-1).photoPath, null);
    assert.match(alertText(), /could not be read again/);
    assert.equal(document.querySelectorAll('form img').length, 0, 'the removed photo does not come back');
    assert.equal(button('Remove photo'), undefined);
  },
);

const failedRefresh = { todo: 'red: a failed Refresh saved entry keeps the reason Save is off (Stage 6zh review)' };

test('a Refresh saved entry that fails still says the crop was saved and what to press', failedRefresh, async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceLoadError = true;
  };
  await editCrop(data);
  await change('details-name', 'Saved draft');
  await click('Save');
  await click('Refresh saved entry');
  assert.match(
    alertText(),
    /Saved, but the catalogue could not be read again\. Refresh saved entry before saving again/,
  );
  assert.ok(button('Refresh saved entry'));
  assert.equal(document.getElementById('details-name').disabled, true);
});

test('a crop saved while the catalogue cannot be read again keeps its fields locked until Refresh saved entry reads it', async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceLoadError = data.writes.length === 1;
  };
  await editCrop(data);
  await change('details-name', 'Saved draft');
  await click('Save');
  assert.equal(document.getElementById('details-name').disabled, true, 'the fields are locked');
  data.referenceLoadError = false;
  await click('Refresh saved entry');
  assert.equal(document.getElementById('details-name').disabled, false, 'a read unlocks them');
});

const writtenRows = { todo: 'red: overrides saved while unread show as the cultivar’s own (Stage 6zh review)' };

test('overrides saved while the catalogue cannot be read again show as the cultivar’s own', writtenRows, async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceLoadError = true;
  };
  await editCultivar(data);
  const rotations = () => document.getElementById('crop-rotation-heading').closest('section').textContent;
  const calendar = () => document.getElementById('calendar-entry-window-0-start_month').closest('section').textContent;
  const inherited = (text) => text.match(/Inherited/g)?.length ?? 0;
  const before = { rotations: inherited(rotations()), calendar: inherited(calendar()) };
  await change('rotation_rules-favourable_after-add', 'plant:crop');
  await change('calendar-entry-window-0-start_month', '5');
  await click('Save');
  assert.match(alertText(), /could not be read again/);
  assert.doesNotMatch(rotations() + calendar(), /Unsaved override/);
  assert.equal(inherited(rotations()), before.rotations - 1, 'the moved rotation link is the cultivar’s own');
  assert.equal(inherited(calendar()), before.calendar - 1, 'the changed calendar entry is the cultivar’s own');
  assert.equal(document.getElementById('calendar-entry-window-0-start_month').value, '5');
});

const removedRow = { todo: 'red: a row removed and saved while unread is gone (Stage 6zh review)' };

test('a calendar activity removed and saved while the catalogue cannot be read again is gone', removedRow, async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceLoadError = true;
  };
  await editCrop(data);
  const calendar = document.getElementById('calendar-entry-window-0-start_month').closest('section');
  const remove = [...calendar.querySelectorAll('button')].find(
    (item) => item.textContent.trim() === 'Remove' && !item.closest('li li'),
  );
  await act(async () => remove.click());
  assert.match(document.body.textContent, /Will be removed when you save/);
  await click('Save');
  assert.match(alertText(), /could not be read again/);
  assert.doesNotMatch(document.body.textContent, /Will be removed when you save/);
});
