/*
 * The header of a page: a frame that draws the Back and the actions it is given, and the
 * title part inside it, which is the page's heading with a line under it on a wide screen.
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { createElement as h, render } from '../../support/ui/dom.mjs';

const nativeMatchMedia = window.matchMedia;

after(cleanupModules);

afterEach(() => {
  window.matchMedia = nativeMatchMedia;
});

const red = (what) => ({ todo: `red: ${what} (Stage 6)` });

// A window as wide as a computer's, or as narrow as a phone's.
function showOn(screen) {
  const matches = (query) => (screen === 'phone') === query.includes('max-width: 639px');
  window.matchMedia = (query) => ({ matches: matches(query), addEventListener() {}, removeEventListener() {} });
}

// The parts, each built from its own file: the title part does not exist before this stage.
async function parts() {
  const external = ['react', 'react-dom', 'react/jsx-runtime'];
  const [{ PageHeader }, { PageTitle }, { BackButton }] = await Promise.all([
    loadModule('src/shared/ui/PageHeader.tsx', 'page-header', { external }),
    loadModule('src/shared/ui/PageTitle.tsx', 'page-title', { external }),
    loadModule('src/shared/ui/BackButton.tsx', 'page-header-back', { external }),
  ]);
  return { PageHeader, PageTitle, BackButton };
}

const header = () => document.querySelector('[data-page-header]');

test('a page title is the heading, with its line under it on a wide screen only', red('no title part'), async () => {
  const { PageHeader, PageTitle } = await parts();
  const title = h(PageTitle, { title: 'Calendar', subtitle: 'Kitchen garden', status: 'Saved' });

  showOn('wide');
  await render(h(PageHeader, null, title));
  assert.equal(header().querySelector('h1').textContent, 'Calendar');
  assert.match(header().textContent, /Kitchen garden/);
  assert.match(header().textContent, /Saved/);

  showOn('phone');
  await render(null);
  await render(h(PageHeader, null, title));
  assert.equal(header().textContent, 'Calendar', 'a phone shows the title alone');
});

test('a page title can be a second heading with an id, for a page inside a dialog', red('no title part'), async () => {
  const { PageHeader, PageTitle } = await parts();
  showOn('phone');
  await render(h(PageHeader, null, h(PageTitle, { title: 'Account', as: 'h2', id: 'sheet-title' })));
  assert.equal(header().querySelector('h1'), null);
  assert.equal(header().querySelector('h2').id, 'sheet-title');
  assert.equal(header().querySelector('h2').tabIndex, -1, 'the title can take the focus');
});

test('a header draws the Back it is given, and keeps its place without one', red('no title part'), async () => {
  const { PageHeader, PageTitle, BackButton } = await parts();
  const pressed = [];
  const title = h(PageTitle, { title: 'Notes' });
  for (const screen of ['wide', 'phone']) {
    showOn(screen);
    await render(null);
    await render(
      h(PageHeader, { back: h(BackButton, { label: 'Back to garden', onClick: () => pressed.push(screen) }) }, title),
    );
    const back = header().querySelector('button');
    assert.equal(back.getAttribute('aria-label'), 'Back to garden', screen);
    assert.equal(back.compareDocumentPosition(header().querySelector('h1')), 4, `${screen}: Back comes first`);
    back.click();

    await render(h(PageHeader, null, title));
    assert.equal(header().querySelector('button'), null, screen);
    assert.ok(header().querySelector('[aria-hidden="true"]'), `${screen}: an empty place where Back would be`);
  }
  assert.deepEqual(pressed, ['wide', 'phone']);
});

test('a control sits right after the title, and the actions after both', red('no title part'), async () => {
  const { PageHeader, PageTitle } = await parts();
  for (const screen of ['wide', 'phone']) {
    showOn(screen);
    await render(null);
    await render(
      h(
        PageHeader,
        { actions: h('button', { id: 'menu' }, 'Menu') },
        h(PageTitle, { title: 'Spring', control: h('select', { id: 'state' }) }),
      ),
    );
    const heading = header().querySelector('h1');
    assert.equal(heading.nextElementSibling, document.getElementById('state'), screen);
    assert.equal(heading.compareDocumentPosition(document.getElementById('menu')), 4, `${screen}: actions come last`);
  }
});
