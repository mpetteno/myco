/*
 * The kit's sheet: a dialog over the screen, which on a phone can fill it as a page with a Back
 * and the workspace menu. What it does with the focus, its pages, its tools and the menu.
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/shared/sheet-modules.ts', 'sheet', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

const nativeMatchMedia = window.matchMedia;

after(cleanupModules);

afterEach(async () => {
  await render(null);
  window.matchMedia = nativeMatchMedia;
});

// A window as wide as a computer's, or as narrow as a phone's.
function showOn(screen) {
  const matches = (query) => (screen === 'phone') === query.includes('max-width: 639px');
  window.matchMedia = (query) => ({ matches: matches(query), addEventListener() {}, removeEventListener() {} });
}

const dialogs = () => [...document.querySelectorAll('dialog[open]')];

// The sheet on top.
const dialog = () => dialogs().at(-1);

const labelled = (label, within = dialog()) =>
  [...within.querySelectorAll('button')].find(
    (item) => item.getAttribute('aria-label') === label || item.textContent.trim() === label,
  );

const press = (button) => act(async () => button.click());

test('a new page of a sheet starts at its top, with the focus on its title', async () => {
  showOn('phone');
  const page = (name) =>
    h(
      m.Sheet,
      { title: name, onClose() {}, phone: { full: true }, focus: { key: name } },
      h('button', { id: 'inside' }, 'Save'),
    );
  await render(page('Menu'));
  const scroller = dialog().querySelector('[data-page-scroll]');
  scroller.scrollTop = 120;
  document.getElementById('inside').focus();

  await render(page('Menu'));
  assert.equal(scroller.scrollTop, 120, 'the same page stays where it is');
  assert.equal(document.activeElement.id, 'inside');

  await render(page('Size'));
  assert.equal(scroller.scrollTop, 0);
  assert.equal(document.activeElement, dialog().querySelector('h2'));
  assert.equal(document.activeElement.textContent, 'Size');
});

test('a closed sheet gives the focus to the element it names, or back to the one that had it', async () => {
  showOn('wide');
  const page = (sheet) =>
    h('div', null, h('button', { id: 'opener' }, 'Open'), h('button', { id: 'named' }, 'Other'), sheet);

  await render(page());
  document.getElementById('opener').focus();
  await render(page(h(m.Sheet, { title: 'Filter', onClose() {} }, 'text')));
  assert.equal(document.activeElement, dialog().querySelector('h2'), 'an open sheet has the focus on its title');
  await render(page());
  assert.equal(document.activeElement.id, 'opener');

  await render(page(h(m.Sheet, { title: 'Filter', onClose() {}, focus: { returnId: 'named' } }, 'text')));
  await render(page());
  assert.equal(document.activeElement.id, 'named');
});

test('a sheet that fills a phone closes with a Back that carries its label, and a panel with Close', async () => {
  let closed = 0;
  const sheet = (phone) => h(m.Sheet, { title: 'Settings', onClose: () => closed++, phone }, 'text');

  showOn('phone');
  await render(sheet({ full: true, backLabel: 'Back to garden' }));
  assert.equal(dialog().dataset.phoneOverlay, 'full');
  assert.ok(dialog().querySelector('[data-page-header]'));
  await press(labelled('Back to garden'));
  assert.equal(closed, 1);

  await render(null);
  await render(sheet({ full: true }));
  await press(labelled('Close'));
  assert.equal(closed, 2);

  await render(null);
  await render(sheet({}));
  assert.equal(dialog().dataset.phoneOverlay, 'compact');
  assert.equal(dialog().querySelector('[data-page-header]'), null);
  await press(labelled('Close', dialog().querySelector('[data-dialog-header]')));
  assert.equal(closed, 3);

  showOn('wide');
  await render(null);
  await render(sheet({ full: true, backLabel: 'Back to garden' }));
  assert.equal(dialog().dataset.phoneOverlay, undefined, 'a wide screen shows every sheet as a panel');
  assert.equal(labelled('Back to garden'), undefined);
  await press(labelled('Close'));
  assert.equal(closed, 4);
});
