/*
 * The kit's buttons and its status line: a button that is busy, an icon button and its name,
 * and a line that is a polite status or an alert.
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

test(
  'a busy button is disabled, says its pending label and is announced',
  { todo: 'red: the button has no busy state (Stage 5)' },
  async () => {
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
  },
);

test(
  'a busy button without a pending label keeps its text and cannot be pressed',
  { todo: 'red: the button has no busy state (Stage 5)' },
  async () => {
    let presses = 0;
    await render(h(Button, { busy: true, onClick: () => presses++ }, 'Save'));
    assert.equal(button().textContent, 'Save');
    button().click();
    assert.equal(presses, 0);
    // Nothing beside the button for a caller that names no pending label.
    assert.equal(button().parentElement.children.length, 1);
  },
);

test('a button that is disabled stays disabled when it is not busy', async () => {
  await render(h(Button, { disabled: true, busy: false, busyLabel: 'Saving…' }, 'Save'));
  assert.equal(button().disabled, true);
});

test(
  'an icon button is named by its label, which is its tooltip too',
  { todo: 'red: there is no icon button in the kit (Stage 5)' },
  async () => {
    const IconButton = await kitPart('IconButton');
    await render(h(IconButton, { label: 'Close' }, h('svg', { 'aria-hidden': true })));
    assert.equal(button().getAttribute('aria-label'), 'Close');
    assert.equal(button().title, 'Close');
    assert.equal(button().type, 'button');
    assert.equal(button().textContent, '');

    await render(h(IconButton, { label: 'Back to gardens', showLabel: true }, h('svg', { 'aria-hidden': true })));
    assert.equal(button().textContent, 'Back to gardens');
    assert.equal(button().getAttribute('aria-label'), 'Back to gardens');
  },
);

test(
  'a status line is a polite status, and an alert by one prop',
  { todo: 'red: there is no status line in the kit (Stage 5)' },
  async () => {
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
  },
);
