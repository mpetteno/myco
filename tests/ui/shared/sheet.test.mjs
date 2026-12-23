/*
 * The kit's sheet: a dialog over the screen, which on a phone can fill it as a page with a Back
 * and the workspace menu. What it does with the focus, its pages, its tools and the menu.
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { useState } from 'react';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { account, signedIn } from '../../support/session.mjs';
import { act, createElement as h } from '../../support/ui/dom.mjs';
import { renderInWorkspace } from '../../support/ui/navigation.mjs';

const m = await loadModule('tests/ui/shared/sheet-modules.ts', 'sheet', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

// Every sheet is drawn inside the workspace's navigation, as the app draws it.
const render = renderInWorkspace(m);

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
    h(m.Sheet, { title: name, onClose() {}, full: true, page: name }, h('button', { id: 'inside' }, 'Save'));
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

  await render(page(h(m.Sheet, { title: 'Filter', onClose() {}, returnFocusId: 'named' }, 'text')));
  await render(page());
  assert.equal(document.activeElement.id, 'named');
});

test(
  'a sheet closed with a question open over it gives the focus once both are gone',
  { todo: 'red: it falls to the page' },
  async () => {
    const screen = (open) => [
      h('button', { key: 'map', id: 'map' }, 'Map'),
      open &&
        h(m.Sheet, { key: 'editor', title: 'Edit composter', onClose() {}, returnFocusId: 'map' }, [
          h('button', { key: 'remove', id: 'remove' }, 'Remove'),
          h(Question, { key: 'question' }),
        ]),
    ];
    let ask;
    function Question() {
      const [asked, setAsked] = useState(false);
      ask = () => setAsked(true);
      return asked && h(m.Sheet, { title: 'Remove it?', onClose() {} }, 'Its removal is recorded.');
    }
    await render(screen(true));
    document.getElementById('remove').focus();
    await act(async () => ask());
    // A browser gives no focus to what is behind an open modal dialog; jsdom would.
    const map = document.getElementById('map');
    map.focus = () => {
      if (!dialogs().length) window.HTMLElement.prototype.focus.call(map);
    };
    await render(screen(false));
    assert.equal(document.activeElement, map);
  },
);

test('Escape on a sheet opened over another closes that one only', async () => {
  showOn('wide');
  const closed = [];
  const over = h(m.Sheet, { title: 'Question', onClose: () => closed.push('question') }, 'text');
  await render(h(m.Sheet, { title: 'Form', onClose: () => closed.push('form') }, over));
  assert.equal(dialogs().length, 2);
  await act(async () => dialog().dispatchEvent(new window.Event('cancel', { cancelable: true })));
  assert.deepEqual(closed, ['question']);
});

test('a sheet that fills a phone closes with a Back that carries its label, and a panel with Close', async () => {
  let closed = 0;
  const sheet = (options) => h(m.Sheet, { title: 'Settings', onClose: () => closed++, ...options }, 'text');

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

test("tools sit above a sheet's content, in a row of their own", async () => {
  showOn('wide');
  await render(
    h(
      m.Sheet,
      { title: 'Calendar', onClose() {} },
      h(m.SheetTools, null, h('button', { id: 'tool' }, 'Today')),
      h('p', { id: 'text' }, 'The month'),
    ),
  );
  const [tool, text] = [document.getElementById('tool'), document.getElementById('text')];
  assert.ok(dialog().contains(tool));
  assert.equal(tool.parentElement.nextElementSibling, text, 'the row of tools comes right before the content');
  assert.equal(tool.parentElement.children.length, 1);
});

test('the menu of a sheet that fills a phone marks the entry its scope names', async () => {
  showOn('phone');
  const panels = { Account: () => h('p', null, 'Your account'), Help: () => null };
  const store = signedIn(account('gardener'));
  const screen = (panel) =>
    h(
      m.SessionProvider,
      { store },
      h(
        m.WorkspacePanelsScope,
        { value: panels },
        h(
          m.SheetMenuScope,
          { value: (props) => h(m.WorkspaceMenu, props) },
          h(m.SheetPanelScope, { value: panel }, h(m.Sheet, { title: 'A page', onClose() {}, full: true }, 'text')),
        ),
      ),
    );

  await render(screen('account'));
  await press(labelled('Menu'));
  assert.equal(labelled('Account').getAttribute('aria-current'), 'page');
  await press(labelled('Account'));
  assert.equal(dialogs().length, 1, 'the entry of the sheet that is open opens nothing');

  await render(null);
  await render(screen(undefined));
  await press(labelled('Menu'));
  assert.equal(labelled('Account').hasAttribute('aria-current'), false);
  await press(labelled('Account'));
  assert.equal(dialogs().length, 2, 'Account opens over the page');
  assert.match(dialog().textContent, /Your account/);
  await press(labelled('Menu'));
  assert.equal(labelled('Account').getAttribute('aria-current'), 'page', 'the Account sheet names itself');
});

test('scrollPanelTop shows the top of the page or the panel around an element', async () => {
  const inner = () => document.getElementById('inner');
  // Marked as a page that scrolls, as the guide's reading pane is on a wide screen.
  const content = h('div', { id: 'inner', 'data-page-scroll': true }, 'text');

  showOn('phone');
  await render(h(m.Sheet, { title: 'Help', onClose() {}, full: true }, content));
  const page = dialog().querySelector('[data-page-scroll]');
  assert.notEqual(page, inner());
  page.scrollTop = 90;
  inner().scrollTop = 30;
  m.scrollPanelTop(inner());
  assert.equal(page.scrollTop, 0);
  assert.equal(inner().scrollTop, 30, 'the element itself is not what scrolls');

  showOn('wide');
  await render(null);
  await render(
    h(
      m.EditorSidebar,
      { id: 'panel', title: 'Calendar', onClose() {}, focusTarget: 'button' },
      h('p', { id: 'inner' }, 'text'),
    ),
  );
  const panel = document.querySelector('#panel [data-panel-scroll]');
  panel.scrollTop = 70;
  m.scrollPanelTop(inner());
  assert.equal(panel.scrollTop, 0);

  await render(h('p', { id: 'inner' }, 'text'));
  m.scrollPanelTop(inner());
  m.scrollPanelTop(null);
});
