/*
 * The kit's buttons and its status line: a button that is busy, an icon button and its name,
 * a button that looks like a link, a row of a list, and a line that is a polite status or an
 * alert.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, announced, createElement as h, render } from '../../support/ui/dom.mjs';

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

test('Undo and Redo show their keys in the tooltip: Command on a Mac, Ctrl elsewhere', async () => {
  const EditHistoryActions = await kitPart('EditHistoryActions');
  const showOn = async (userAgent) => {
    Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
    await render(null);
    await render(h(EditHistoryActions, { canUndo: true, canRedo: true, onUndo() {}, onRedo() {} }));
    return [...document.querySelectorAll('button')].map((item) => [
      item.getAttribute('aria-label'),
      item.title,
      item.getAttribute('aria-keyshortcuts'),
    ]);
  };
  try {
    assert.deepEqual(await showOn('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)'), [
      ['Undo', 'Undo (⌘Z)', 'Meta+Z'],
      ['Redo', 'Redo (⇧⌘Z)', 'Shift+Meta+Z'],
    ]);
    assert.deepEqual(await showOn('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), [
      ['Undo', 'Undo (Ctrl+Z)', 'Control+Z'],
      ['Redo', 'Redo (Ctrl+Y)', 'Control+Y'],
    ]);
  } finally {
    delete navigator.userAgent;
  }
});

// What a link looks like is checked in a browser: tests/browser/smoke.spec.mjs.
test('a button of any look says which page is current', async () => {
  for (const variant of ['link', 'primary']) {
    await render(h(Button, { variant }, 'Crops'));
    assert.equal(button().hasAttribute('aria-current'), false);

    await render(h(Button, { variant, 'aria-current': 'page' }, 'Crops'));
    assert.equal(button().getAttribute('aria-current'), 'page');
    assert.equal(button().disabled, false, 'the open page can still be pressed');
  }
});

test('a list row is one button named by its title and detail, and says it is pressed', async () => {
  const ListRow = await kitPart('ListRow');
  let presses = 0;
  await render(h(ListRow, { title: 'Kitchen garden', detail: '400 × 300 cm · Your garden', onClick: () => presses++ }));
  assert.equal(document.querySelectorAll('button').length, 1);
  assert.equal(button().type, 'button');
  assert.deepEqual(
    [...button().children].map((part) => part.textContent),
    ['Kitchen garden', '400 × 300 cm · Your garden'],
  );
  assert.equal(button().hasAttribute('aria-pressed'), false);
  button().click();
  assert.equal(presses, 1);

  await render(h(ListRow, { title: 'Kitchen garden', 'aria-pressed': true, disabled: true, onClick: () => presses++ }));
  assert.equal(button().getAttribute('aria-pressed'), 'true');
  assert.deepEqual(
    [...button().children].map((part) => part.textContent),
    ['Kitchen garden'],
  );
  button().click();
  assert.equal(presses, 1, 'a disabled row cannot be pressed');
});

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

test('a button that opens a panel says it is expanded, not that it is pressed', async () => {
  await render(h(Button, { open: true }, 'Summary'));
  assert.equal(button().getAttribute('aria-expanded'), 'true');
  assert.equal(button().hasAttribute('aria-pressed'), false);
  await render(h(Button, { open: false }, 'Summary'));
  assert.equal(button().getAttribute('aria-expanded'), 'false');
});

test('a button looks on while its panel is open or its choice is on, and only then', async () => {
  const { CanvasControl } = await loadModule('src/features/canvas/components/CanvasControl.tsx', 'control', external);
  for (const [name, element] of [
    ['Button', (props) => h(Button, props, 'Summary')],
    ['CanvasControl', (props) => h(CanvasControl, { icon: 'more', label: 'Summary', ...props })],
  ]) {
    const pressed = name === 'Button' ? 'aria-pressed' : 'pressed';
    for (const [props, on] of [
      [{ open: true }, true],
      [{ [pressed]: true }, true],
      [{ open: false }, false],
      [{ [pressed]: false }, false],
      [{}, false],
    ]) {
      await render(element(props));
      assert.equal(button().hasAttribute('data-active'), on, `${name} ${JSON.stringify(props)}`);
    }
  }
});

test('a finger held on a button beside a drawing shows its name, and letting go then presses nothing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { CanvasControl } = await loadModule('src/features/canvas/components/CanvasControl.tsx', 'control', external);
  let presses = 0;
  await render(h(CanvasControl, { icon: 'fit', label: 'Fit garden', onClick: () => presses++ }));
  const pointer = (type, pointerType = 'touch') =>
    act(async () => button().dispatchEvent(Object.assign(new window.Event(type, { bubbles: true }), { pointerType })));
  const wait = (ms) => act(async () => t.mock.timers.tick(ms));
  const press = () => act(async () => button().click());
  const held = () => button().parentElement.hasAttribute('data-held');

  await pointer('pointerdown');
  await wait(200);
  assert.equal(held(), false);
  await pointer('pointerup');
  await press();
  assert.equal(presses, 1, 'a tap is a press');
  await wait(1000);
  assert.equal(held(), false, 'and shows nothing');

  await pointer('pointerdown');
  await wait(600);
  assert.equal(held(), true);
  await pointer('pointerup');
  await press();
  assert.equal(held(), false);
  assert.equal(presses, 1, 'the name was asked for, not the press');

  await pointer('pointerdown');
  await wait(600);
  await pointer('pointercancel');
  assert.equal(held(), false, 'the column was scrolled');
  await pointer('pointerdown');
  await pointer('pointerup');
  await press();
  assert.equal(presses, 2, 'the next tap presses again');

  await pointer('pointerdown');
  await wait(600);
  await pointer('pointerup');
  await wait(600);
  await press();
  assert.equal(presses, 3, 'a phone may send no click after a hold, and the next press is one');

  await pointer('pointerdown', 'mouse');
  await wait(600);
  assert.equal(held(), false, 'a mouse shows the name on hover');
  await pointer('pointerup', 'mouse');
  await press();
  assert.equal(presses, 4);
});
