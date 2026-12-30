/*
 * The list of keyboard shortcuts: on a computer the question mark opens it, and so does its entry
 * in the menu; a phone has neither. See docs/planting.md, "Lay out the garden".
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { signedIn } from '../../support/session.mjs';
import { shellRoot } from '../../support/shell.mjs';
import {
  act,
  createElement as h,
  createRoot as createReactRoot,
  emulatePhone,
  root,
  setRoot,
  unmount,
} from '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/shared/keyboard-shortcuts-modules.ts', 'keyboard-shortcuts', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
  supabaseClient: '({ auth: {} })',
});

after(cleanupModules);
afterEach(unmount);

const session = signedIn(m.toAppUser({ id: 'gardener', email: 'gardener@example.test', user_metadata: {} }));
const createRoot = shellRoot({ createRoot: createReactRoot, createElement: h, ...m, session });

// A page with the menu in its header and a field, as a screen of the workspace has.
async function show(place = { destination: 'gardens', onNavigate: () => {} }) {
  setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(
      h(
        m.WorkspaceNavigationProvider,
        place,
        h(m.WorkspaceMenu),
        h('input', { id: 'a-field', 'aria-label': 'A field' }),
      ),
    ),
  );
}

const button = (label) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent.trim() === label || item.getAttribute('aria-label') === label,
  );

const click = (label) => act(async () => button(label).click());

const list = () =>
  [...document.querySelectorAll('dialog[open]')].find(
    (dialog) => dialog.querySelector('h2')?.textContent === 'Keyboard shortcuts',
  );

async function press(key, modifiers = {}, target = document.body) {
  const event = new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers });
  await act(async () => target.dispatchEvent(event));
  return event;
}

test('the question mark opens the list of shortcuts, with the keys of this computer', async () => {
  await show();
  assert.equal(list(), undefined);
  const event = await press('?', { shiftKey: true });
  assert.equal(event.defaultPrevented, true);
  const rows = [...list().querySelectorAll('dl > div')].map((row) => [
    row.querySelector('dt').textContent,
    row.querySelector('dd').textContent,
  ]);
  assert.deepEqual(rows, [
    ['Undo', 'Ctrl+Z'],
    ['Redo', 'Ctrl+Y'],
    ['Copy the selected bed or area', 'Ctrl+C'],
    ['Paste the copied bed or area', 'Ctrl+V'],
    ['Delete the selected bed or area', 'Backspace or Delete'],
    ['Choose several areas of a bed, to change them together', 'Shift + click'],
    ['Select the next or the previous bed or area', 'Arrow keys'],
    ['Open the selected bed, or the controls of the selected area', 'Enter'],
    ['Deselect', 'Esc'],
    ['Move the view', 'Shift + arrow keys'],
    ['Zoom in and out', '+ and -'],
    ['Move the selected bed by 5 cm', 'Alt + arrow keys'],
    ['Show this list', '?'],
  ]);
  assert.deepEqual(
    [...list().querySelectorAll('h3')].map((heading) => heading.textContent),
    ['In a draft', 'On a drawing', 'Everywhere'],
  );
  await click('Close');
  assert.equal(list(), undefined);
});

test('the question mark is left to a field, to a key combination and to an open dialog', async () => {
  await show();
  const typed = await press('?', {}, document.getElementById('a-field'));
  assert.equal(typed.defaultPrevented, false);
  await press('?', { ctrlKey: true });
  await press('?', { metaKey: true });
  await press('/');
  assert.equal(list(), undefined);
  await click('Menu');
  await press('?');
  assert.equal(list(), undefined, 'the menu is a dialog: the key is its own');
});

test('the menu opens the list on a computer', async () => {
  await show();
  await click('Menu');
  const entries = [...document.querySelectorAll('dialog[open] nav button')].map((item) => item.textContent);
  assert.deepEqual(entries.slice(-2), ['Keyboard shortcuts', 'Account']);
  await click('Keyboard shortcuts');
  assert.ok(list());
  assert.equal(document.querySelectorAll('dialog[open]').length, 1, 'the menu closed first');
});

test('on a phone, neither the question mark nor the menu opens the list', async (t) => {
  t.after(emulatePhone());
  await show();
  await press('?');
  assert.equal(list(), undefined);
  await click('Menu');
  assert.ok(button('Account'));
  assert.equal(button('Keyboard shortcuts'), undefined);
});

test('the pages before the workspace, which have no keys to list, have neither the entry nor the key', async () => {
  await show({ destination: null });
  await press('?');
  assert.equal(list(), undefined);
  await click('Menu');
  assert.ok(button('Account'));
  assert.equal(button('Keyboard shortcuts'), undefined);
});
