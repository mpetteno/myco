/*
 * The kit's sidebar: a panel beside the screen on a wide window and a page on a phone. Its
 * header, how it closes, and the bed inspector, the one panel that stays in place while closed.
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h } from '../../support/ui/dom.mjs';
import { renderInWorkspace } from '../../support/ui/navigation.mjs';

const m = await loadModule('tests/ui/shared/sidebar-modules.ts', 'sidebar', {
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

const labelled = (label, within = document) =>
  [...within.querySelectorAll('button')].find(
    (item) => item.getAttribute('aria-label') === label || item.textContent.trim() === label,
  );

const press = (button) => act(async () => button.click());

// The element and those around it, up to the page.
function chain(element) {
  const items = [];
  for (let item = element; item && item.id !== 'root'; item = item.parentElement) items.push(item);
  return items;
}

// How a panel shows on a wide screen: always, never, or only from a large screen up.
function shown(element) {
  const items = chain(element);
  if (items.some((item) => item.hidden)) return 'never';
  const off = items.find((item) => item.classList.contains('hidden'));
  if (!off) return 'always';
  return [...off.classList].some((name) => /^lg:(flex|contents)$/.test(name)) ? 'large' : 'never';
}

test('Close closes a sidebar and gives the focus to the control it names', { todo: 'red: agreed for 8e' }, async () => {
  showOn('wide');
  let closed = 0;
  await render(
    h(
      'div',
      null,
      h('button', { id: 'opener' }, 'Calendar'),
      h(
        m.EditorSidebar,
        { id: 'panel', title: 'Calendar', focusTarget: 'opener', onClose: () => closed++ },
        h('p', null, 'The month'),
      ),
    ),
  );
  const panel = document.getElementById('panel');
  assert.equal(panel.tagName, 'ASIDE');
  assert.equal(panel.querySelector('h2').textContent, 'Calendar');
  // Its own landmark has the name: the part that scrolls is a group in it, not a second one.
  assert.equal(panel.querySelector('[role="region"]'), null);
  assert.equal(panel.querySelector('[data-panel-scroll][role="group"]').getAttribute('aria-label'), 'Calendar');
  assert.equal(labelled('Close', panel).getAttribute('aria-label'), 'Close Calendar');
  await press(labelled('Close', panel));
  assert.equal(closed, 1);
  assert.equal(document.activeElement.id, 'opener');
});

test(
  'a sidebar that may not be closed has its control off, on a wide screen and on a phone',
  { todo: 'red: agreed for 8e' },
  async () => {
    let closed = 0;
    const sidebar = h(
      m.EditorSidebar,
      {
        id: 'panel',
        title: 'Composter',
        focusTarget: 'opener',
        onClose: () => closed++,
        closeDisabled: true,
      },
      'text',
    );
    showOn('wide');
    await render(sidebar);
    assert.equal(labelled('Close').disabled, true);

    showOn('phone');
    await render(null);
    await render(sidebar);
    const page = document.querySelector('dialog[open]');
    assert.equal(page.dataset.phoneOverlay, 'full', 'a phone shows the sidebar as a page');
    assert.ok(page.querySelector('#panel'));
    assert.equal(page.querySelector('aside'), null, 'the page has its title: no landmark repeats it');
    assert.equal(labelled('Close', page).disabled, true, 'Back carries the words of the control');
    assert.equal(closed, 0);
  },
);

test('the bed inspector stays in place while closed on a wide screen, and keeps what was typed', async () => {
  showOn('wide');
  const inspector = (open) =>
    h(
      m.InspectorPanel,
      { title: 'Bed summary', open, focusTarget: 'opener', onClose() {} },
      h('input', { id: 'typed', defaultValue: '' }),
    );
  const panel = () => document.getElementById('bed-inspector');

  await render(inspector(true));
  assert.equal(shown(panel()), 'always');
  document.getElementById('typed').value = 'Basil';

  await render(inspector(false));
  assert.equal(shown(panel()), 'never');
  assert.equal(document.getElementById('typed').value, 'Basil');

  await render(inspector(true));
  assert.equal(shown(panel()), 'always');
  assert.equal(document.getElementById('typed').value, 'Basil');

  await render(inspector(undefined));
  assert.equal(shown(panel()), 'large', 'not told, it shows from a large screen up');
  assert.equal(document.getElementById('typed').value, 'Basil');
});

test('on a phone the bed inspector is a page while open and is not there otherwise', async () => {
  showOn('phone');
  const inspector = (open) =>
    h(
      m.InspectorPanel,
      {
        title: 'Bed summary',
        subtitle: 'Herbs',
        open,
        focusTarget: 'opener',
        onClose() {},
        phoneBackLabel: 'Back to bed',
      },
      'text',
    );
  await render(inspector(true));
  const page = document.querySelector('dialog[open]');
  assert.ok(page.querySelector('#bed-inspector'));
  assert.ok(labelled('Back to bed', page));
  assert.match(page.textContent, /Herbs/);

  for (const open of [false, undefined]) {
    await render(inspector(open));
    assert.equal(document.querySelector('dialog'), null);
    assert.equal(document.getElementById('bed-inspector'), null);
  }
});

test(
  'a sidebar shows its subtitle under the title, or its controls before Close',
  { todo: 'red: agreed for 8e' },
  async () => {
    const sidebar = (header) =>
      h(m.EditorSidebar, { id: 'panel', title: 'Draft history', focusTarget: 'opener', onClose() {}, header }, 'text');
    const after = (first, second) => first.compareDocumentPosition(second) === 4;

    showOn('wide');
    await render(sidebar(h(m.SidebarSubtitle, null, 'Spring')));
    const top = document.querySelector('#panel header');
    const [title, subtitle] = [top.querySelector('h2'), top.querySelector('p')];
    assert.equal(subtitle.textContent, 'Spring');
    assert.ok(after(title, subtitle) && after(subtitle, labelled('Close', top)));

    await render(sidebar(h('button', { id: 'refresh' }, 'Refresh')));
    const refresh = document.getElementById('refresh');
    assert.ok(top.contains(refresh), 'controls sit in the header');
    assert.ok(after(top.querySelector('h2'), refresh) && after(refresh, labelled('Close', top)));

    await render(sidebar(false));
    assert.deepEqual(
      [...top.querySelectorAll('h2, p, button')].map((item) => item.textContent),
      ['Draft history', 'Close'],
    );

    showOn('phone');
    for (const header of [h(m.SidebarSubtitle, null, 'Spring'), h('button', { id: 'refresh' }, 'Spring')]) {
      await render(null);
      await render(sidebar(header));
      const page = document.querySelector('dialog[open]');
      const line = [...page.querySelectorAll('p, button')].find((item) => item.textContent === 'Spring');
      assert.ok(
        after(page.querySelector('h2'), line) && after(line, page.querySelector('#panel')),
        'above the content',
      );
    }
  },
);

test('a subtitle takes the look of where it stands: a panel on a phone looks like one on a wide window', async () => {
  const props = { id: 'panel', title: 'Compost A', focusTarget: 'opener', onClose() {} };
  const header = h(m.SidebarSubtitle, null, 'Spring');
  const subtitle = () => [...document.querySelectorAll('p')].find((item) => item.textContent === 'Spring');

  showOn('wide');
  await render(h(m.SidebarPanel, { ...props, header }, 'text'));
  const inPanel = subtitle().className;

  showOn('phone');
  await render(null);
  await render(h(m.SidebarPanel, { ...props, header }, 'text'));
  assert.equal(subtitle().className, inPanel, 'a panel on a phone');

  await render(null);
  await render(h(m.EditorSidebar, { ...props, header }, 'text'));
  assert.notEqual(subtitle().className, inPanel, 'the row of tools of a page keeps its own look');
});

test(
  'a sidebar is a page on a phone, and a panel that must stay a panel says so',
  { todo: 'red: agreed for 8e' },
  async () => {
    showOn('phone');
    const props = { id: 'panel', title: 'Compost A', focusTarget: 'opener', onClose() {} };
    await render(h(m.EditorSidebar, props, 'text'));
    assert.equal(document.querySelector('dialog[open]').dataset.phoneOverlay, 'full');

    let closed = 0;
    await render(null);
    await render(h(m.SidebarPanel, { ...props, onClose: () => closed++ }, 'text'));
    assert.equal(document.querySelector('dialog'), null);
    assert.equal(document.getElementById('panel').tagName, 'ASIDE');
    await press(labelled('Close'));
    assert.equal(closed, 1);
  },
);

test(
  'a sidebar that goes with the focus inside it gives the focus to its control, or to the drawing',
  { todo: 'red: agreed for 8e' },
  async () => {
    showOn('wide');
    const page = (open, disabled = false) =>
      h(
        'div',
        null,
        h('button', { id: 'opener', disabled }, 'Settings'),
        h('div', { id: 'drawing', 'data-editor-drawing': '', tabIndex: 0 }),
        h('button', { id: 'elsewhere' }, 'Other'),
        open &&
          h(
            m.EditorSidebar,
            { id: 'panel', title: 'Settings', focusTarget: 'opener', onClose() {} },
            h('button', { id: 'save' }, 'Save'),
          ),
      );
    const openWithFocus = async (id) => {
      await render(page(true));
      await act(async () => document.getElementById(id).focus());
    };
    await openWithFocus('save');
    await render(page(false));
    assert.equal(document.activeElement.id, 'opener');

    // The control waits for the save that closed the panel.
    await openWithFocus('save');
    await render(page(false, true));
    assert.equal(document.activeElement.id, 'drawing');

    await openWithFocus('elsewhere');
    await render(page(false));
    assert.equal(document.activeElement.id, 'elsewhere', 'a focus outside the panel is left where it is');
  },
);
