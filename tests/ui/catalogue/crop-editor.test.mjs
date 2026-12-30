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
  discardChanges,
  fixture,
  goBack,
  I18nProvider,
  navigationFixture,
  open,
  root,
  showCatalogueSection,
  statusText,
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
  await goBack();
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
    const crop = data.catalogue.crops[0];
    crop.name = draft.details.name;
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

test('a cultivar photo removed and saved while the catalogue cannot be read again stays removed', async () => {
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
});

test('a Refresh saved entry that fails still says the crop was saved and what to press', async () => {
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

test('overrides saved while the catalogue cannot be read again show as the cultivar’s own', async () => {
  const data = fixture();
  data.afterCropSave = () => {
    data.referenceLoadError = true;
  };
  await editCultivar(data);
  const section = (id) => document.getElementById(id).closest('section');
  const rotations = () => section('crop-rotation-heading');
  const calendar = () => section('calendar-entry-window-0-start_month');
  // The badges that say a row comes from the crop or the family.
  const inherited = (element) =>
    [...element.querySelectorAll('span, p, div')].filter((item) => item.textContent.trim() === 'Inherited').length;
  const before = { rotations: inherited(rotations()), calendar: inherited(calendar()) };
  await change('rotation_rules-favourable_after-add', 'crop:crop');
  await change('calendar-entry-window-0-start_month', '5');
  await click('Save');
  assert.match(alertText(), /could not be read again/);
  assert.doesNotMatch(rotations().textContent + calendar().textContent, /Unsaved override/);
  assert.equal(inherited(rotations()), before.rotations - 1, 'the moved rotation link is the cultivar’s own');
  assert.equal(inherited(calendar()), before.calendar - 1, 'the changed calendar entry is the cultivar’s own');
  assert.equal(document.getElementById('calendar-entry-window-0-start_month').value, '5');
});

test('a calendar activity removed and saved while the catalogue cannot be read again is gone', async () => {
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
  assert.match(document.body.textContent, /will be removed when you save/);
  await click('Save');
  assert.match(alertText(), /could not be read again/);
  assert.doesNotMatch(document.body.textContent, /will be removed when you save/);
});

test("a crop save whose answer was lost, pressed again, is the person's own save", async () => {
  const data = fixture();
  await editCrop(data);
  data.losing('saveCrop');
  await change('details-name', 'Sugar melon');
  await click('Save');
  assert.match(alertText(), /connection/i);
  await click('Save');
  assert.equal(alertText(), '');
  assert.match(statusText(), /All changes saved/);
  assert.equal(data.writes.length, 1, 'the crop is written once');
});

test('what changed after a lost answer is saved over what the first press wrote', async () => {
  const data = fixture();
  await editCultivar(data);
  data.losing('saveCrop');
  await change('companion_rules-companion-add', 'crop:crop');
  await click('Save');
  assert.match(alertText(), /connection/i);
  await change('details-name', 'Sweeter');
  await click('Save');
  assert.equal(alertText(), '');
  const [first, second] = data.writes;
  assert.equal(first.changes.length, 1);
  assert.equal(second.version, 2, 'the version the first press wrote');
  assert.equal(second.details.name, 'Sweeter');
  assert.deepEqual(second.changes, [], 'the companion is not added twice');
});

test('a link added by a press whose answer was lost, then removed, is removed', async () => {
  const data = fixture();
  await editCultivar(data);
  data.losing('saveCrop');
  await change('companion_rules-companion-add', 'crop:crop');
  await click('Save');
  await click('Remove Watermelon');
  await change('details-name', 'Sweeter');
  await click('Save');
  assert.equal(alertText(), '');
  const [change_] = data.writes.at(-1).changes;
  assert.equal(change_.remove, true);
  assert.ok(change_.id, 'the row the first press made');
});

test('a crop someone else changed is refused, after a lost answer too', async () => {
  const data = fixture();
  await editCrop(data);
  data.losing('saveCrop');
  await change('details-name', 'Mine');
  await click('Save');
  data.catalogue.crops[0].version++;
  data.lastRequests = {};
  await click('Save');
  assert.match(alertText(), /changed/);
  assert.equal(document.getElementById('details-name').value, 'Mine', 'what was typed stays');
});

test('Discard changes asks before it undoes the page', async () => {
  await editCrop(fixture());
  await change('details-name', 'Changed');
  await click('Discard changes');
  const question = document.querySelector('dialog');
  assert.match(question?.textContent ?? '', /Discard your changes to Watermelon\?/);
  await click('Keep editing');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.getElementById('details-name').value, 'Changed');
  button('Discard changes').focus();
  await discardChanges();
  assert.equal(document.activeElement.textContent, 'Watermelon', 'the button is gone: the title has the focus');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
});

test('the buttons of a calendar activity say which activity and which months', async () => {
  await editCrop(fixture());
  assert.ok(button('Remove Apr–Jun'), 'the months of a range');
  await click('Remove Activity 1');
  assert.match(document.body.textContent, /Activity 1 will be removed when you save\./);
  await click('Undo removing Activity 1');
  assert.ok(button('Remove Activity 1'));
});

test('every note of a crop is written on several lines', async () => {
  await editCrop(fixture());
  for (const id of ['details-notes', 'depth-seed-notes'])
    assert.equal(document.getElementById(id).tagName, 'TEXTAREA', id);
});

test('what was discarded after a lost answer is not saved with the next change', async () => {
  const data = fixture();
  data.catalogue.cultivars[0].photoPath = 'catalogue/old';
  await editCultivar(data);
  data.losing('saveCrop');
  await click('Remove photo');
  await click('Save');
  assert.match(alertText(), /connection/i);
  await discardChanges();
  assert.equal(document.querySelectorAll('form img').length, 0, 'the entry as the first press left it');
  assert.equal(alertText(), '');
  await change('details-notes', 'Only this');
  await click('Save');
  assert.equal(data.writes.length, 2);
  assert.equal(data.writes[1].version, 2);
  assert.equal('photoPath' in data.writes[1], false);
});

test('a press that never arrived and was discarded is never written', async () => {
  const data = fixture();
  await editCultivar(data);
  data.saveWait = async () => {
    throw { message: 'TypeError: Failed to fetch', code: '' };
  };
  await change('details-name', 'Discarded');
  await click('Save');
  data.saveWait = undefined;
  await discardChanges();
  await change('details-notes', 'Only this');
  await click('Save');
  assert.deepEqual(
    data.writes.map(({ details }) => details.name),
    ['Crimson Sweet'],
  );
});

test('discarding with no connection after a lost answer waits for Refresh saved entry', async () => {
  const data = fixture();
  await editCultivar(data);
  data.losing('saveCrop');
  await change('details-name', 'Mine');
  await click('Save');
  data.referenceLoadError = true;
  await discardChanges();
  assert.equal(document.getElementById('details-name').disabled, true);
  data.referenceLoadError = false;
  await click('Refresh saved entry');
  assert.equal(document.getElementById('details-name').disabled, false);
  await change('details-notes', 'Only this');
  await click('Save');
  assert.equal(alertText(), '');
});

test('a press sent again and refused for a passing reason is kept', async () => {
  const data = fixture();
  await editCrop(data);
  data.losing('saveCrop');
  await change('details-name', 'Mine');
  await click('Save');
  data.refusedOnce = '57014';
  await click('Save');
  assert.notEqual(alertText(), '');
  assert.doesNotMatch(alertText(), /changed/);
  await click('Save');
  assert.equal(alertText(), '');
  assert.equal(data.writes.length, 1);
});

test('an entry left after a lost answer opens again as it was saved', async () => {
  const data = fixture();
  await editCultivar(data);
  data.losing('saveCrop');
  await change('details-name', 'Mine');
  await click('Save');
  await goBack();
  await click('Discard and leave');
  await act(async () => document.querySelector('[data-detail-entry="cultivar"]').click());
  await change('details-notes', 'Again');
  await click('Save');
  assert.equal(alertText(), '');
});

test('a crop with no name says so at its field, and saves nothing', async () => {
  const data = fixture();
  await editCrop(data);
  await change('details-name', '');
  await act(async () => document.getElementById('details-name').form.requestSubmit());
  assert.equal(document.getElementById('details-name-error').textContent, 'Fill in this field.');
  assert.equal(document.activeElement.id, 'details-name');
  assert.deepEqual(data.writes ?? [], []);
});

test('an empty base dressing shows the amount of the feed level typed', async () => {
  await editCrop(fixture());
  const shown = () =>
    ['base_compost_kg', 'base_manure_kg', 'base_pellets_g'].map((key) =>
      document.getElementById(`care-${key}`).getAttribute('placeholder'),
    );
  await change('care-organic_feed_level', 'medium');
  assert.deepEqual(shown(), ['2.5', '3', '150']);
  await change('care-organic_feed_level', 'low');
  assert.deepEqual(shown(), ['1', '0', '0']);
});

test('in Italian the watering advice is typed in Italian, and the save leaves the original', async () => {
  const data = fixture();
  const original = 'Water generously in dry periods';
  data.references.plant_guidance[0].watering_notes = original;
  data.translations = {
    entries: [],
    translations: [
      {
        entity: 'plant_guidance',
        entry_id: 'care',
        locale: 'it',
        source_version: 1,
        source_fields: { watering_notes: original },
        version: 1,
        fields: { watering_notes: 'Irriga nei periodi secchi' },
      },
    ],
  };
  await open(InLanguage, { locale: 'en', onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Edit');
  await act(async () => root.render(createElement(InLanguage, { locale: 'it', onBack() {} })));
  const advice = () => document.querySelector('[id$="care-watering_notes"]');
  assert.equal(advice().value, 'Irriga nei periodi secchi');
  await change(advice().id, 'Irriga spesso in estate');
  await click('Salva');
  const [crop, translation] = data.writes;
  assert.equal(crop.table, 'crop_editor');
  assert.equal(crop.draft.rows.find((row) => row.key === 'care').values.watering_notes, original);
  assert.equal(translation.table, 'catalogue_translations');
  assert.deepEqual(
    translation.changes.map((change) => [change.locale, change.fields.watering_notes]),
    [['it', 'Irriga spesso in estate']],
  );
  assert.equal(advice().value, 'Irriga spesso in estate');
  assert.equal(button('Salva').disabled, true);
});
