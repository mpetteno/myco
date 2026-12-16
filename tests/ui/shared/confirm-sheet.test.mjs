/*
 * The kit's confirmation dialog: an alert dialog described by what its action does, with the
 * action first and the way back last. It runs the action once at a time, stays open and busy
 * while it runs, and shows why it failed.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const external = { external: ['react', 'react-dom', 'react/jsx-runtime'] };

// The dialog is loaded by the test that needs it: this file was written before it.
const confirmSheet = async () =>
  (await loadModule('src/shared/ui/ConfirmSheet.tsx', 'ConfirmSheet', external)).ConfirmSheet;

const dialog = () => document.querySelector('dialog[open]');

const button = (label) =>
  [...dialog().querySelectorAll('button')].find(
    (item) => item.textContent.trim() === label || item.getAttribute('aria-label') === label,
  );

const press = (label) => act(async () => button(label).click());

// Escape, as the browser reports it: a `cancel` the dialog may refuse.
const escape = () => act(async () => dialog().dispatchEvent(new window.Event('cancel', { cancelable: true })));

// Asks to delete a garden. The test answers the action by hand, through `resolve` and `reject`.
async function ask(props = {}) {
  const ConfirmSheet = await confirmSheet();
  const seen = { confirms: 0, cancels: 0 };
  const question = {
    title: 'Delete “Garden”?',
    actionLabel: 'Delete garden',
    busyLabel: 'Deleting…',
    cancelLabel: 'Keep garden',
    onConfirm: () => {
      seen.confirms += 1;
      return new Promise((resolve, reject) => Object.assign(seen, { resolve, reject }));
    },
    onCancel: () => {
      seen.cancels += 1;
    },
    ...props,
  };
  await render(h(ConfirmSheet, question, h('p', null, 'Deletes this garden and all its beds.')));
  return seen;
}

after(cleanupModules);

test(
  'a confirmation is an alert dialog named by its question and described by what its action does',
  { todo: 'red: the confirmation dialog does not exist yet (Stage 5)' },
  async () => {
    await ask();
    assert.equal(dialog().getAttribute('role'), 'alertdialog');
    assert.equal(document.getElementById(dialog().getAttribute('aria-labelledby')).textContent, 'Delete “Garden”?');
    assert.equal(
      document.getElementById(dialog().getAttribute('aria-describedby')).textContent,
      'Deletes this garden and all its beds.',
    );
  },
);

test(
  'the action comes first and the way back last, which says Cancel unless it has words of its own',
  { todo: 'red: the confirmation dialog does not exist yet (Stage 5)' },
  async () => {
    await ask();
    const words = () => [...dialog().querySelectorAll('button:not([aria-label])')].map((item) => item.textContent);
    assert.deepEqual(words(), ['Delete garden', 'Keep garden']);
    await ask({ cancelLabel: undefined });
    assert.deepEqual(words(), ['Delete garden', 'Cancel']);
  },
);

test(
  'while its action runs a confirmation is busy: a second press runs nothing and it cannot be left',
  { todo: 'red: the confirmation dialog does not exist yet (Stage 5)' },
  async () => {
    const seen = await ask();
    await press('Delete garden');
    assert.equal(seen.confirms, 1);
    assert.equal(button('Deleting…').disabled, true);
    assert.equal(button('Keep garden').disabled, true);
    assert.equal(button('Close').disabled, true);

    await press('Deleting…');
    await escape();
    assert.equal(seen.confirms, 1);
    assert.equal(seen.cancels, 0);

    // The caller closes the dialog once the action is done. Left open, it can be used again.
    await act(async () => seen.resolve());
    assert.equal(button('Delete garden').disabled, false);
    assert.equal(button('Keep garden').disabled, false);
  },
);

test(
  'a confirmation whose action fails stays open, says why and can be tried again',
  { todo: 'red: the confirmation dialog does not exist yet (Stage 5)' },
  async () => {
    const seen = await ask();
    const failure = () => dialog().querySelector('[role="alert"]').textContent;
    await press('Delete garden');
    assert.equal(failure(), '');
    await act(async () => seen.reject(Error('Network failed')));
    assert.ok(dialog(), 'the dialog is still open');
    assert.match(failure(), /Check your connection/);
    assert.equal(
      document.getElementById(dialog().getAttribute('aria-describedby')).textContent,
      'Deletes this garden and all its beds.',
      'the dialog is still described by what it asks, not by the failure',
    );

    await press('Delete garden');
    assert.equal(seen.confirms, 2);
    assert.equal(failure(), '', 'the failure is gone while the action runs again');
    await act(async () => seen.resolve());
  },
);

test(
  'Escape and the close button cancel a confirmation that is not busy',
  { todo: 'red: the confirmation dialog does not exist yet (Stage 5)' },
  async () => {
    const seen = await ask();
    await escape();
    assert.equal(seen.cancels, 1);
    await press('Close');
    assert.equal(seen.cancels, 2);
    assert.equal(seen.confirms, 0);
  },
);
