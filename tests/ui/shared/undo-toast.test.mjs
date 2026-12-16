/*
 * The app's Undo message: it says what was removed and offers
 * Undo for eight seconds, a second message takes the place of the first, Undo gives the focus
 * to what the screen names, and an open sheet draws the message so that it is never under it.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const external = { external: ['react', 'react-dom', 'react/jsx-runtime'] };

// The parts are loaded by the test that needs them: this file was written before them.
const kit = () => loadModule('tests/ui/shared/undo-toast-modules.ts', 'undo-toast', external);

// The message as a person sees it, or null when none shows.
const toast = () => document.querySelector('[data-undo-toast]');

const announced = () => [...document.querySelectorAll('[role="status"]')].map((item) => item.textContent).join('');

const press = (button) => act(async () => button.click());

const undoButton = () => [...toast().querySelectorAll('button')].find((item) => item.textContent === 'Undo');

// A screen with a bed that can be removed and restored, under the host; with `sheet`, a sheet is open over it.
async function mount({ sheet = false } = {}) {
  const { Sheet, UndoToastHost, useUndoMessage } = await kit();
  const seen = { undone: [] };
  function Screen() {
    seen.message = useUndoMessage();
    return h('button', { id: 'bed' }, 'Bed');
  }
  const draw = (open) =>
    render(h(UndoToastHost, null, h(Screen), open && h(Sheet, { title: 'Bed settings', onClose() {} }, 'Settings')));
  await draw(sheet);
  seen.draw = draw;
  seen.remove = (text = 'Bed removed') =>
    act(async () =>
      seen.message.show({ text, onUndo: () => seen.undone.push(text), focus: () => document.getElementById('bed') }),
    );
  return seen;
}

after(cleanupModules);

test(
  'a removal is announced with a way to undo it',
  { todo: 'red: there is no Undo message yet (Stage 5)' },
  async () => {
    const screen = await mount();
    assert.equal(toast(), null);
    assert.equal(announced(), '');
    await screen.remove();
    assert.equal(announced(), 'Bed removed');
    assert.equal(toast().querySelector('[role="status"]').textContent, 'Bed removed');
    assert.ok(undoButton());
    assert.notEqual(document.activeElement, undoButton(), 'the message does not take the focus');
  },
);

test(
  'Undo takes the removal back once, removes the message and gives the focus to what the screen names',
  { todo: 'red: there is no Undo message yet (Stage 5)' },
  async () => {
    const screen = await mount();
    await screen.remove();
    await press(undoButton());
    assert.deepEqual(screen.undone, ['Bed removed']);
    assert.equal(toast(), null);
    assert.equal(document.activeElement, document.getElementById('bed'));
  },
);

test(
  'the message goes after eight seconds, but not while it is pointed at or holds the focus',
  { todo: 'red: there is no Undo message yet (Stage 5)' },
  async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const pass = (ms) => act(async () => t.mock.timers.tick(ms));
    const point = (type) => act(async () => toast().dispatchEvent(new window.MouseEvent(type, { bubbles: true })));
    const screen = await mount();

    await screen.remove();
    await pass(7999);
    assert.ok(toast());
    await pass(1);
    assert.equal(toast(), null);
    assert.deepEqual(screen.undone, []);

    await screen.remove();
    await point('pointerover');
    await pass(60_000);
    assert.ok(toast(), 'it stays while pointed at');
    await point('pointerout');
    await pass(7999);
    assert.ok(toast());
    await pass(1);
    assert.equal(toast(), null);

    await screen.remove();
    await act(async () => undoButton().focus());
    await pass(60_000);
    assert.ok(toast(), 'it stays while it holds the focus');
    await act(async () => undoButton().blur());
    await pass(8000);
    assert.equal(toast(), null);
  },
);

test(
  'a second removal takes the place of the first, with eight seconds of its own',
  { todo: 'red: there is no Undo message yet (Stage 5)' },
  async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const pass = (ms) => act(async () => t.mock.timers.tick(ms));
    const screen = await mount();
    await screen.remove('Bed removed');
    await pass(5000);
    await screen.remove('Area removed');
    assert.equal(announced(), 'Area removed');
    await pass(5000);
    assert.ok(toast(), 'the time of the first message does not end the second');
    await press(undoButton());
    assert.deepEqual(screen.undone, ['Area removed']);
  },
);

test(
  'the screen takes its message away, and the message goes with its screen',
  { todo: 'red: there is no Undo message yet (Stage 5)' },
  async () => {
    const screen = await mount();
    await screen.remove();
    await act(async () => screen.message.dismiss());
    assert.equal(toast(), null);

    await screen.remove();
    const { UndoToastHost } = await kit();
    await render(h(UndoToastHost, null));
    assert.equal(toast(), null);
  },
);

test(
  'an open sheet draws the message, and the page draws it again once the sheet is closed',
  { todo: 'red: there is no Undo message yet (Stage 5)' },
  async () => {
    const screen = await mount({ sheet: true });
    await screen.remove();
    const sheet = document.querySelector('dialog[open]');
    assert.ok(sheet.contains(toast()), 'in the sheet, which covers the page');
    assert.equal(announced(), 'Bed removed');

    await screen.draw(false);
    assert.equal(document.querySelector('dialog[open]'), null);
    assert.ok(toast(), 'on the page');
    assert.equal(announced(), 'Bed removed');
  },
);
