/*
 * When the advice reads the garden's history again. The history is one shared query: a window
 * focus reads it only once it is a minute old, and a screen hidden behind the catalogue reads
 * nothing until it is shown again.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, adviceReferences, click, editDraft, f, garden, open } from '../../support/ui/workspace.mjs';

const MINUTE_MS = 60_000;

const red = { todo: 'red: the garden history through one query (Stage 5)' };

const located = { ...garden, location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' } };

// The person comes back from another window.
const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

// The bed editor of the draft, with its advice: it reads the garden's history.
async function openBedWithAdvice(t) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await open({ garden: located, references: adviceReferences() });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  return f().suggestionReads;
}

const laterThanFresh = (t) => t.mock.timers.setTime(Date.now() + MINUTE_MS + 1);

test('a focus right after the bed opens reads no history', red, async (t) => {
  const reads = await openBedWithAdvice(t);
  assert.ok(reads > 0, 'the bed read the history when it opened');
  await focusWindow();
  assert.equal(f().suggestionReads, reads);
});

test('a focus once the history is a minute old reads it again', async (t) => {
  const reads = await openBedWithAdvice(t);
  laterThanFresh(t);
  await focusWindow();
  assert.equal(f().suggestionReads, reads + 1);
});

test(
  'with the catalogue open over the garden a focus reads nothing, and Back reads the history once',
  red,
  async (t) => {
    const reads = await openBedWithAdvice(t);
    await click('App menu');
    await act(async () =>
      [...document.querySelectorAll('dialog[open] button')]
        .find((item) => item.textContent.trim() === 'Catalogue')
        .click(),
    );
    laterThanFresh(t);
    await focusWindow();
    assert.equal(f().suggestionReads, reads, 'the hidden bed reads nothing');
    await click('Back to bed');
    assert.equal(f().suggestionReads, reads + 1, 'shown again, it catches up');
    await focusWindow();
    assert.equal(f().suggestionReads, reads + 1, 'and is fresh again');
  },
);
