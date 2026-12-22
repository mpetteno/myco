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

const wordsNameTheButton = { todo: 'red: the words name Refresh saved entry, not a button off the page (Stage 6zh)' };

test(
  'a crop saved while the catalogue cannot be read again says to press the button the editor offers',
  wordsNameTheButton,
  async () => {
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
  },
);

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
  assert.equal(document.getElementById(notes).value, '');
});
