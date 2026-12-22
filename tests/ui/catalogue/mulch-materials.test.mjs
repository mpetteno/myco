import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { catalogueFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement, createRoot, root, setRoot } from '../../support/ui/dom.mjs';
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
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, value);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
}

// Every saved material has a category.
const organic = { id: 'organic', name: 'Organic mulch', code: 'organic' };

// The living mulch choices come from the plant catalogue: `plants` are its crops.
async function open({ isAdmin = false, ...data }, loadError = false, plants = []) {
  globalThis.__fixture = catalogueFixture({
    catalogueAdmin: isAdmin,
    mulchCatalogue: data,
    catalogue: { families: [], plants, cultivars: [], rules: [] },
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

const savedAfterSwitch = { todo: 'red: the panel keeps its saved line as worded when it saved (Stage 6zl-2)' };

test('a saved line shown before a language switch shows in the new language', savedAfterSwitch, async () => {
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
