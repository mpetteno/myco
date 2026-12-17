/*
 * The kit's buttons and its status line: a button that is busy, an icon button and its name,
 * a button that looks like a link, a row of a list, and a line that is a polite status or an
 * alert.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { announced, createElement as h, render } from '../../support/ui/dom.mjs';

const external = { external: ['react', 'react-dom', 'react/jsx-runtime'] };

const { Button } = await loadModule('src/shared/ui/Button.tsx', 'button', external);

// Parts this file was written before: each is loaded by the test that needs it.
const kitPart = async (name) => (await loadModule(`src/shared/ui/${name}.tsx`, name, external))[name];

const button = () => document.querySelector('button');

after(cleanupModules);

test('a busy button is disabled, says its pending label and is announced', async () => {
  await render(h(Button, { busy: false, busyLabel: 'Saving…' }, 'Save'));
  assert.equal(button().textContent, 'Save');
  assert.equal(button().disabled, false);
  assert.equal(announced(/Saving…/), false);

  await render(h(Button, { busy: true, busyLabel: 'Saving…' }, 'Save'));
  assert.equal(button().textContent, 'Saving…');
  assert.equal(button().disabled, true);
  assert.equal(button().getAttribute('aria-busy'), 'true');
  assert.ok(announced(/Saving…/), 'a screen reader hears that the save started');

  await render(h(Button, { busy: false, busyLabel: 'Saving…' }, 'Save'));
  assert.equal(button().textContent, 'Save');
  assert.equal(button().hasAttribute('aria-busy'), false);
  assert.equal(announced(/Saving…/), false);
});

test('a busy button without a pending label keeps its text and cannot be pressed', async () => {
  let presses = 0;
  await render(h(Button, { busy: true, onClick: () => presses++ }, 'Save'));
  assert.equal(button().textContent, 'Save');
  button().click();
  assert.equal(presses, 0);
  // Nothing beside the button for a caller that names no pending label.
  assert.equal(button().parentElement.children.length, 1);
});

test('a button that is disabled stays disabled when it is not busy', async () => {
  await render(h(Button, { disabled: true, busy: false, busyLabel: 'Saving…' }, 'Save'));
  assert.equal(button().disabled, true);
});

test('an icon button is named by its label, which is its tooltip too', async () => {
  const IconButton = await kitPart('IconButton');
  await render(h(IconButton, { label: 'Close' }, h('svg', { 'aria-hidden': true })));
  assert.equal(button().getAttribute('aria-label'), 'Close');
  assert.equal(button().title, 'Close');
  assert.equal(button().type, 'button');
  assert.equal(button().textContent, '');

  await render(h(IconButton, { label: 'Back to gardens', showLabel: true }, h('svg', { 'aria-hidden': true })));
  assert.equal(button().textContent, 'Back to gardens');
  assert.equal(button().getAttribute('aria-label'), 'Back to gardens');
});

test('a link button says which page is current', { todo: 'red: the button has no link look (Stage 6)' }, async () => {
  await render(h(Button, { variant: 'link' }, 'Crops'));
  const classes = () => [...button().classList];
  assert.ok(!classes().includes('undefined'), 'the look is one the button knows');
  assert.ok(classes().includes('underline'), 'a link is underlined');
  assert.ok(classes().includes('w-auto'), 'a link is as wide as its text unless the caller says otherwise');
  assert.ok(!classes().includes('font-semibold'), 'a link is not bold');
  assert.equal(button().hasAttribute('aria-current'), false);

  await render(h(Button, { variant: 'link', width: 'full', 'aria-current': 'page' }, 'Crops'));
  assert.equal(button().getAttribute('aria-current'), 'page');
  assert.ok(classes().includes('w-full'));
  // The open page is filled and bold in place of underlined: the look reads the attribute.
  for (const look of ['aria-[current=page]:no-underline', 'aria-[current=page]:font-semibold'])
    assert.ok(classes().includes(look), `the open page has ${look}`);
  assert.ok(
    classes().some((name) => name.startsWith('aria-[current=page]:bg-')),
    'the open page is filled',
  );
});

test(
  'a list row is one button named by its title and detail, and says it is pressed',
  { todo: 'red: the kit has no list row (Stage 6)' },
  async () => {
    const ListRow = await kitPart('ListRow');
    let presses = 0;
    await render(
      h(ListRow, { title: 'Kitchen garden', detail: '400 × 300 cm · Your garden', onClick: () => presses++ }),
    );
    assert.equal(document.querySelectorAll('button').length, 1);
    assert.equal(button().type, 'button');
    assert.deepEqual(
      [...button().children].map((part) => part.textContent),
      ['Kitchen garden', '400 × 300 cm · Your garden'],
    );
    assert.equal(button().hasAttribute('aria-pressed'), false);
    button().click();
    assert.equal(presses, 1);

    await render(
      h(ListRow, { title: 'Kitchen garden', 'aria-pressed': true, disabled: true, onClick: () => presses++ }),
    );
    assert.equal(button().getAttribute('aria-pressed'), 'true');
    assert.deepEqual(
      [...button().children].map((part) => part.textContent),
      ['Kitchen garden'],
    );
    button().click();
    assert.equal(presses, 1, 'a disabled row cannot be pressed');
  },
);

test('a status line is a polite status, and an alert by one prop', async () => {
  const StatusText = await kitPart('StatusText');
  await render(h(StatusText, null, 'Loading gardens…'));
  assert.equal(document.querySelector('p').getAttribute('role'), 'status');
  assert.ok(announced(/Loading gardens…/));

  await render(h(StatusText, { alert: true }, 'Could not load the gardens.'));
  assert.equal(document.querySelector('p').getAttribute('role'), 'alert');

  // An empty line stays in the page, so the text that arrives later is announced.
  await render(h(StatusText, null));
  assert.equal(document.querySelector('p').getAttribute('role'), 'status');
  assert.equal(document.querySelector('p').textContent, '');
});
