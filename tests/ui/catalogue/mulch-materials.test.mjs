import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { catalogueFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement, createRoot, labelled, root, setRoot } from '../../support/ui/dom.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

const loadPanel = () =>
  loadModule('tests/ui/catalogue/mulch-materials-modules.ts', 'panel', {
    plugins: [standInPlugin()],
    external: ['react', 'react-dom', 'react/jsx-runtime'],
  });

const panel = await loadPanel();
after(cleanupModules);

const button = (label) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent.trim() === label || item.getAttribute('aria-label') === label,
  );

async function click(label) {
  const item = button(label);
  assert.ok(item, `Missing button: ${label}`);
  await act(async () => item.click());
}

async function type(id, value) {
  const input = document.getElementById(id);
  assert.ok(input);
  await act(async () => {
    const { prototype } = input.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement : window.HTMLInputElement;
    Object.getOwnPropertyDescriptor(prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

// Every saved material has a category.
const organic = { id: 'organic', name: 'Organic mulch', code: 'organic' };

// The living mulch choices come from the plant catalogue: `crops`.
async function open({ isAdmin = false, ...data }, loadError = false, crops = []) {
  globalThis.__fixture = catalogueFixture({
    catalogueAdmin: isAdmin,
    mulchCatalogue: data,
    catalogue: { families: [], crops, cultivars: [], rules: [] },
    mulchLoadError: loadError,
    writes: [],
    removals: [],
  });
  setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(inWorkspace(panel, createElement(panel.MulchCataloguePanel))));
}

test('readers can search names and notes without seeing editing controls', async () => {
  await open({
    categories: [organic],
    types: [
      { id: 'straw', name: 'Straw', notes: 'Dry material', version: 1, categoryId: 'organic' },
      { id: 'chips', name: 'Wood chips', notes: '', version: 1, categoryId: 'organic' },
    ],
  });
  assert.equal(button('Add mulch type'), undefined);
  assert.equal(button('Edit Straw'), undefined);
  assert.equal(button('Remove Straw'), undefined);
  await type('mulch-catalogue-search', 'DRY');
  assert.equal(document.querySelectorAll('li').length, 1);
  assert.match(document.querySelector('li').textContent, /Straw/);
  await type('mulch-catalogue-search', 'missing');
  assert.match(document.body.textContent, /No matching mulch types/);
});

test('administrators add and edit types; failed writes preserve the form and allow a retry', async () => {
  await open({ isAdmin: true, types: [], categories: [organic] });
  assert.match(document.body.textContent, /No mulch types yet/);
  await click('Add mulch type');
  await type('mulch-type-name', ' Straw ');
  await type('mulch-type-notes', ' Dry material ');
  await act(async () => {
    const select = document.getElementById('mulch-category');
    select.value = 'organic';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await type('mulch-default-depth', '2.5');
  globalThis.__fixture.saveError = '23505';
  await click('Save mulch type');
  assert.match(document.body.textContent, /already exists/);
  assert.equal(document.getElementById('mulch-type-name').value, ' Straw ');
  globalThis.__fixture.saveError = null;
  await click('Save mulch type');
  assert.match(document.body.textContent, /Mulch type|Catalogue saved/);
  assert.equal(document.getElementById('mulch-type-notes').value, ' Dry material ');
  await type('mulch-type-notes', 'Updated notes');
  await click('Save mulch type');
  assert.equal(document.getElementById('mulch-type-notes').value, 'Updated notes');
  await click('Back to catalogue');
  await click('Edit Straw');
  assert.equal(document.getElementById('mulch-type-notes').value, 'Updated notes');
  assert.equal(document.getElementById('mulch-default-depth').value, '2.5');
  assert.equal(globalThis.__fixture.writes.at(-1).current.version, 1);
});

test('a saved line shown before a language switch shows in the new language', async () => {
  await open({ isAdmin: true, types: [], categories: [organic] });
  const shown = (locale) =>
    act(async () =>
      root.render(
        createElement(panel.I18nProvider, { locale }, inWorkspace(panel, createElement(panel.MulchCataloguePanel))),
      ),
    );
  await shown('en');
  await click('Add mulch type');
  await type('mulch-type-name', 'Straw');
  await act(async () => {
    const select = document.getElementById('mulch-category');
    select.value = 'organic';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await click('Save mulch type');
  await click('Back to catalogue');
  assert.match(document.body.textContent, /Mulch type saved\./);
  await shown('it');
  assert.match(document.body.textContent, /Tipo di pacciamatura salvato\./);
});

test('load retry and refreshed administrator revocation remove editing controls', async () => {
  const data = {
    isAdmin: true,
    categories: [organic],
    types: [{ id: 'straw', name: 'Straw', notes: '', version: 1, categoryId: 'organic' }],
  };
  await open(data, true);
  assert.match(document.body.textContent, /Could not connect\. Check your connection and try again\./);
  globalThis.__fixture.mulchLoadError = false;
  await click('Try again');
  await click('Edit Straw');
  await type('mulch-type-name', 'Straw revised');
  globalThis.__fixture.saveError = '42501';
  await click('Save mulch type');
  assert.match(document.body.textContent, /Only catalogue administrators/);
  assert.equal(document.getElementById('mulch-type-name').value, 'Straw revised');
  // The changed form asks before it is left, as everywhere in the workspace.
  await click('Back to catalogue');
  await click('Discard and leave');
  globalThis.__fixture.catalogueAdmin = false;
  await click('Refresh catalogue');
  assert.equal(button('Add mulch type'), undefined);
  assert.equal(button('Edit Straw'), undefined);
  assert.equal(button('Remove Straw'), undefined);
});

test('admin removal confirms the selected material, supports cancellation, and retains it after failed requests', async () => {
  await open({
    isAdmin: true,
    categories: [organic],
    types: [
      { id: 'straw', name: 'Straw', notes: '', version: 3, categoryId: 'organic' },
      { id: 'chips', name: 'Wood chips', notes: '', version: 1, categoryId: 'organic' },
    ],
  });
  await click('Remove Straw');
  assert.match(document.querySelector('dialog').textContent, /Remove Straw\?/);
  assert.match(document.querySelector('dialog').textContent, /Existing garden plans/);
  await click('Cancel');
  assert.equal(globalThis.__fixture.removals.length, 0);
  await click('Remove Straw');
  globalThis.__fixture.removalError = '40001';
  await click('Remove from catalogue');
  assert.match(document.querySelector('dialog').textContent, /Someone changed this\. Reload and try again\./);
  assert.ok(button('Edit Straw'));
  assert.equal(globalThis.__fixture.removals[0].current.version, 3);
  globalThis.__fixture.removalError = '42501';
  await click('Remove from catalogue');
  assert.match(document.querySelector('dialog').textContent, /Only catalogue administrators/);
  globalThis.__fixture.removalError = null;
  await click('Remove from catalogue');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(button('Edit Straw'), undefined);
  assert.ok(button('Edit Wood chips'));
  assert.match(document.body.textContent, /Catalogue entry removed/);
});

test('removal prevents duplicate submission and dismissal while the request is pending', async () => {
  await open({
    isAdmin: true,
    categories: [organic],
    types: [{ id: 'straw', name: 'Straw', notes: '', version: 1, categoryId: 'organic' }],
  });
  let finish;
  globalThis.__fixture.removalWait = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  await click('Remove Straw');
  await click('Remove from catalogue');
  assert.equal(button('Removing…').disabled, true);
  assert.equal(button('Cancel').disabled, true);
  await click('Removing…');
  await click('Cancel');
  assert.equal(globalThis.__fixture.removals.length, 1);
  await act(async () => finish());
  assert.equal(document.querySelector('dialog'), null);
});

test('a removal reads the catalogue again before its dialog closes', async () => {
  await open({
    isAdmin: true,
    categories: [organic],
    types: [{ id: 'straw', name: 'Straw', notes: '', version: 1, categoryId: 'organic' }],
  });
  const reads = () => globalThis.__fixture.reads.filter((name) => name === 'mulch').length;
  assert.equal(reads(), 1);
  await click('Remove Straw');
  await click('Remove from catalogue');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(reads(), 2);
  assert.equal(button('Remove Straw'), undefined);
});

test('living mulch is shown without material-management controls and cannot be created manually', async () => {
  await open(
    {
      isAdmin: true,
      categories: [
        { id: 'organic', name: 'Organic mulch', code: 'organic' },
        { id: 'living', name: 'Living mulch', code: 'living' },
      ],
      types: [{ id: 'straw', name: 'paglia', notes: '', version: 1, categoryId: 'organic' }],
    },
    false,
    [{ id: 'basil', familyId: 'mint', name: 'Basil', notes: '', version: 1, livingMulchEnabled: true }],
  );
  const section = document.querySelector('section[aria-label="Living mulch"]');
  assert.match(section.textContent, /Basil/);
  assert.ok(button('Open crop Basil'));
  assert.equal(button('Edit Basil'), undefined);
  assert.equal(button('Remove Basil'), undefined);
  assert.ok(button('Edit paglia'));
  await click('Add mulch type');
  assert.deepEqual(
    [...document.getElementById('mulch-category').options].map((option) => option.value),
    ['organic'],
  );
  assert.equal(document.getElementById('mulch-living-plant'), null);
});

test('a material someone else changed says so in the words every screen uses', async () => {
  await open({
    isAdmin: true,
    categories: [organic],
    types: [{ id: 'straw', name: 'Straw', notes: '', version: 3, categoryId: 'organic' }],
  });
  await click('Remove Straw');
  globalThis.__fixture.removalError = '40001';
  await click('Remove from catalogue');
  assert.match(document.querySelector('dialog').textContent, /Someone changed this\. Reload and try again\./);
});

// Chooses the option that reads `text` in a select, as a person does.
async function choose(select, text) {
  const option = [...select.options].find((item) => item.textContent === text);
  assert.ok(option, `No option "${text}"`);
  await act(async () => {
    select.value = option.value;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
}

const optionTexts = (select) => [...select.options].map((option) => option.textContent);
const chosen = (select) => select.selectedOptions[0].textContent;
const described = (control) => document.getElementById(control.getAttribute('aria-describedby')).textContent;

test('a new material offers every look, says what a look is for and starts as Other', async () => {
  await open({ isAdmin: true, types: [], categories: [organic] });
  await click('Add mulch type');
  assert.deepEqual(optionTexts(labelled('Look')), [
    'Straw',
    'Hay',
    'Leaves',
    'Bark',
    'Cardboard',
    'Compost',
    'Grass clippings',
    'Fabric',
    'Other',
  ]);
  assert.equal(chosen(labelled('Look')), 'Other');
  assert.equal(
    described(labelled('Look')),
    'The colour it is drawn in on the beds, and the weight its layers are estimated with.',
  );
});

test('the look chosen for a new material is saved and shown again', async () => {
  await open({ isAdmin: true, types: [], categories: [organic] });
  await click('Add mulch type');
  await type('mulch-type-name', 'Wood chips');
  await choose(labelled('Look'), 'Bark');
  await click('Save mulch type');
  assert.equal(globalThis.__fixture.writes.at(-1).details.look, 'bark');
  await click('Back to catalogue');
  await click('Edit Wood chips');
  assert.equal(chosen(labelled('Look')), 'Bark');
});

// The saved material Golden cover, whose look is straw, opened by an administrator.
async function editGoldenCover() {
  await open({
    isAdmin: true,
    categories: [organic],
    types: [{ id: 'straw', name: 'Golden cover', notes: '', version: 1, categoryId: 'organic', look: 'straw' }],
  });
  await click('Edit Golden cover');
}

test('a material opens with its own look', async () => {
  await editGoldenCover();
  assert.equal(chosen(labelled('Look')), 'Straw');
});

test('another look is a change the form asks about', async () => {
  await editGoldenCover();
  await choose(labelled('Look'), 'Hay');
  await click('Back to catalogue');
  assert.ok(button('Discard and leave'), 'the look chosen is not saved yet');
});

test('a look changed is saved with its material, the name as it was', async () => {
  await editGoldenCover();
  await choose(labelled('Look'), 'Hay');
  await click('Save mulch type');
  const { details, current } = globalThis.__fixture.writes.at(-1);
  assert.equal(details.look, 'hay');
  assert.equal(details.name, 'Golden cover', 'the name is as it was');
  assert.equal(current.id, 'straw');
});

// Whether the form has a field with that label.
const offers = (label) =>
  [...document.querySelectorAll('label')].some((item) => item.textContent.trim().startsWith(label));

// The two materials of the built-in workflows, which the drawings colour by what they are.
const builtIn = [
  { id: 'compost', name: 'Compost', notes: '', version: 1, categoryId: 'organic', role: 'compost', look: 'compost' },
  {
    id: 'cuttings',
    name: 'Green manure cuttings',
    notes: '',
    version: 1,
    categoryId: 'organic',
    role: 'green_manure_cuttings',
    look: 'grass',
  },
];

test('compost and the cuttings of a green manure offer no look, as they are drawn by what they are', async () => {
  await open({ isAdmin: true, categories: [organic], types: builtIn });
  await click('Edit Compost');
  assert.equal(offers('Name'), true);
  assert.equal(offers('Look'), false);
  await click('Back to catalogue');
  await click('Edit Green manure cuttings');
  assert.equal(offers('Look'), false);
});

test('a material that offers no look keeps the one it has when it is saved, and offers none after it', async () => {
  await open({ isAdmin: true, categories: [organic], types: builtIn });
  await click('Edit Green manure cuttings');
  await type('mulch-type-notes', 'Left where they fall');
  await click('Save mulch type');
  const { details } = globalThis.__fixture.writes.at(-1);
  assert.deepEqual([details.look, details.notes], ['grass', 'Left where they fall']);
  assert.equal(offers('Look'), false);
});

test('in Italian compost offers no Aspetto', async () => {
  await open({ isAdmin: true, categories: [organic], types: builtIn });
  await act(async () =>
    root.render(
      createElement(panel.I18nProvider, { locale: 'it' }, inWorkspace(panel, createElement(panel.MulchCataloguePanel))),
    ),
  );
  await click('Modifica Compost');
  assert.equal(offers('Nome'), true);
  assert.equal(offers('Aspetto'), false);
});

test('in Italian the look is Aspetto, with its choices and what it is for', async () => {
  await open({
    isAdmin: true,
    categories: [organic],
    types: [{ id: 'cloth', name: 'Woven sheet', notes: '', version: 1, categoryId: 'organic', look: 'fabric' }],
  });
  await act(async () =>
    root.render(
      createElement(panel.I18nProvider, { locale: 'it' }, inWorkspace(panel, createElement(panel.MulchCataloguePanel))),
    ),
  );
  await click('Modifica Woven sheet');
  assert.deepEqual(optionTexts(labelled('Aspetto')), [
    'Paglia',
    'Fieno',
    'Foglie',
    'Corteccia',
    'Cartone',
    'Compost',
    'Sfalci d’erba',
    'Telo',
    'Altro',
  ]);
  assert.equal(chosen(labelled('Aspetto')), 'Telo');
  assert.equal(
    described(labelled('Aspetto')),
    'Il colore con cui è disegnata sulle prode e il peso con cui si stimano i suoi strati.',
  );
});
