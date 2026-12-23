/*
 * When the advice reads the garden's history again. The history is one shared query: a window
 * focus reads it only once it is a minute old, a screen hidden behind the catalogue reads
 * nothing until it is shown again, and a corrected record reads it again once.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  adviceReferences,
  change,
  click,
  clickBack,
  editDraft,
  f,
  field,
  garden,
  inspectAction,
  open,
  submit,
  switchPage,
} from '../../support/ui/workspace.mjs';

const MINUTE_MS = 60_000;

const located = { ...garden, location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' } };

// The person comes back from another window.
const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

// The bed editor of the draft, with its crop ideas open: they read the garden's history.
async function openBedWithAdvice(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await open({ garden: located, references: adviceReferences() });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Advice');
  await click('Crop ideas');
  return f().suggestionReads;
}

const laterThanFresh = (t) => t.mock.timers.setTime(Date.now() + MINUTE_MS + 1);

test('a focus right after the crop ideas open reads no history', async (t) => {
  const reads = await openBedWithAdvice(t);
  assert.ok(reads > 0, 'the crop ideas read the history when they opened');
  await focusWindow();
  assert.equal(f().suggestionReads, reads);
});

test('a focus once the history is a minute old reads it again', async (t) => {
  const reads = await openBedWithAdvice(t);
  laterThanFresh(t);
  await focusWindow();
  assert.equal(f().suggestionReads, reads + 1);
});

test('with the catalogue open over the garden a focus reads nothing, and Back reads the history once', async (t) => {
  const reads = await openBedWithAdvice(t);
  await click('Menu');
  await act(async () =>
    [...document.querySelectorAll('dialog[open] button')]
      .find((item) => item.textContent.trim() === 'Catalogue')
      .click(),
  );
  laterThanFresh(t);
  await focusWindow();
  assert.equal(f().suggestionReads, reads, 'the hidden bed reads nothing');
  await clickBack('Back to bed');
  assert.equal(f().suggestionReads, reads + 1, 'shown again, it catches up');
  await focusWindow();
  assert.equal(f().suggestionReads, reads + 1, 'and is fresh again');
});

test('a record corrected from the garden shown reads the history of the bed again once', async (t) => {
  const reads = await openBedWithAdvice(t);
  await switchPage('actualState');
  await inspectAction('Correct record');
  await click('Save correction');
  await change(field('Title'), 'Corrected layout');
  await submit();
  await editDraft();
  assert.equal(f().suggestionReads, reads + 1);
});
