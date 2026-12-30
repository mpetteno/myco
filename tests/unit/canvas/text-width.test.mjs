/*
 * How wide a text comes out on a drawing. A width is measured once: a drawing places its names
 * again on every frame of a pan, and does not ask the canvas for the same text each time.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

// The texts the canvas was asked to measure, each with the font set at that moment.
const measured = [];

const surface = {
  font: '',
  measureText(text) {
    measured.push(`${this.font}: ${text}`);
    return { width: text.length * 7 };
  },
};

const previousDocument = globalThis.document;
globalThis.document = { createElement: () => ({ getContext: () => surface }) };

const { textWidthPx } = await loadModule('src/features/canvas/utils/textWidth.ts', 'text-width');

after(() => {
  globalThis.document = previousDocument;
  cleanupModules();
});

test('a text is measured once for each size, however often its width is asked', () => {
  assert.equal(textWidthPx('Pomodoro', 13), 56);
  assert.equal(textWidthPx('Pomodoro', 13), 56);
  assert.equal(textWidthPx('Pomodoro', 11), 56);
  assert.equal(textWidthPx('Pomodoro', 13), 56);
  assert.equal(textWidthPx('Basilico', 13), 56);
  assert.deepEqual(measured, [
    '13px system-ui, sans-serif: Pomodoro',
    '11px system-ui, sans-serif: Pomodoro',
    '13px system-ui, sans-serif: Basilico',
  ]);
});
