/*
 * The jsdom page every UI test runs in. Importing it makes the page, puts the
 * browser globals the app reads on `globalThis`, fills in what jsdom lacks and
 * loads React into that page; a harness or test file then adds only what its
 * screen needs. After each test the page's React root is unmounted and the
 * browser storage cleared; after the file the page is closed.
 */

import assert from 'node:assert/strict';
import { after, afterEach } from 'node:test';

import { JSDOM } from 'jsdom';

export const dom = new JSDOM(
  '<!doctype html><html lang="en"><head><meta name="theme-color"></head><body><div id="root"></div></body></html>',
  { url: 'http://localhost/' },
);

for (const key of [
  'window',
  'document',
  'HTMLElement',
  'Element',
  'HTMLInputElement',
  'HTMLSelectElement',
  'HTMLTextAreaElement',
  'Event',
  'MouseEvent',
  'KeyboardEvent',
])
  globalThis[key] = dom.window[key];

// jsdom has dialogs but cannot open them.
window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
};

window.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open');
};

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

export const { act, createElement } = await import('react');
export const { createRoot } = await import('react-dom/client');

/** The page's React root, or null. A test or harness makes it and stores it with `setRoot`. */
export let root = null;

/** Stores the page's React root, so it is unmounted after the test. */
export function setRoot(value) {
  root = value;
  return value;
}

/** The element React renders into. */
export const container = () => document.getElementById('root');

/** Renders `element` into the page, making a plain React root first if there is none. */
export async function render(element) {
  root ??= createRoot(container());
  await act(async () => root.render(element));
}

/**
 * The control of the label whose text starts with `text`, inside `within`:
 * how a person finds a field. Fails with the labels it saw when there is none.
 */
export function labelled(text, within = document) {
  const labels = [...within.querySelectorAll('label')];
  const control = labels.find((label) => label.textContent.trim().startsWith(text))?.control;
  if (!control) throw new Error(`No field labelled "${text}"; labels: ${labels.map((l) => l.textContent.trim())}`);
  return control;
}

/** Unmounts the page's React root, as when a person leaves the app. */
export async function unmount() {
  if (root) await act(async () => root.unmount());
  root = null;
}

afterEach(async () => {
  await unmount();
  window.localStorage.clear();
  window.sessionStorage.clear();
  // A screen that reached Supabase without a stand-in would otherwise show a lost connection.
  const unstubbed = globalThis.__mycoUnstubbedCalls ?? [];
  globalThis.__mycoUnstubbedCalls = [];
  assert.deepEqual(unstubbed, [], 'every Supabase call of the test has a stand-in');
});

after(() => dom.window.close());
