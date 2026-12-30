/*
 * The jsdom page every UI test runs in. Importing it makes the page, puts the
 * browser globals the app reads on `globalThis`, fills in what jsdom lacks and
 * loads React into that page; a harness or test file then adds only what its
 * screen needs. It also holds the test's store of loaded data, which `render`
 * and the shell root (tests/support/shell.mjs) put above what they draw. After
 * each test the page's React root is unmounted, the store emptied, the browser
 * storage cleared and the address put back to `/`; after the file the page is
 * closed. A test fails when its page ever said the mark a saved text holds for
 * the numbers of its areas (`drawnMarks`).
 */

import assert from 'node:assert/strict';
import { after, afterEach } from 'node:test';
import { inspect, isDeepStrictEqual } from 'node:util';

import { QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from 'jsdom';

import { cleanupModules, loadModule } from '../loader.mjs';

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
  'MutationObserver',
])
  globalThis[key] = dom.window[key];

// jsdom lays nothing out, so it has no ResizeObserver: nothing changes size here, unless a test stands in its own.
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
};

// jsdom has dialogs but cannot open them.
window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '');
};

// Like a browser, closing an open dialog fires `close` in a later task.
window.HTMLDialogElement.prototype.close = function () {
  if (!this.hasAttribute('open')) return;
  this.removeAttribute('open');
  setTimeout(() => this.dispatchEvent(new window.Event('close')), 0);
};

// Like a browser, a control switched off while it has the focus loses it; jsdom leaves it there.
new window.MutationObserver(() => {
  const { activeElement } = document;
  if (activeElement?.matches(':disabled')) activeElement.blur();
}).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled'] });

// A comparison that involves page nodes is made here and, when it fails,
// reports each node in a line. Left to assert, a failure prints both values
// and diffs them even with a message, and a node holds the whole document:
// that diff runs for minutes and gigabytes and ends with no test named.
const isNode = (value) => value instanceof window.Node;
const holdsNode = (value) => isNode(value) || (Array.isArray(value) && value.some(isNode));

const brief = (value) => {
  if (Array.isArray(value)) return `[${value.map(brief).join(', ')}]`;
  if (!isNode(value)) return inspect(value, { depth: 2, breakLength: Infinity });
  const text = value.textContent.trim().replace(/\s+/g, ' ');
  const shown = text.length > 60 ? `${text.slice(0, 60)}…` : text;
  return `<${value.localName ?? value.nodeName}${value.id ? `#${value.id}` : ''}${shown ? ` "${shown}"` : ''}>`;
};

const sameness = {
  equal: [Object.is, true],
  strictEqual: [Object.is, true],
  notEqual: [Object.is, false],
  notStrictEqual: [Object.is, false],
  deepEqual: [isDeepStrictEqual, true],
  deepStrictEqual: [isDeepStrictEqual, true],
};

for (const [name, [same, wanted]] of Object.entries(sameness)) {
  const compare = assert[name];
  assert[name] = function (actual, expected, message) {
    // Node rejects an explicit undefined message, so a failure would lose its diff.
    if (!holdsNode(actual) && !holdsNode(expected))
      return compare.call(this, actual, expected, ...(message === undefined ? [] : [message]));
    if (same(actual, expected) === wanted) return;
    throw new assert.AssertionError({
      message: message ?? `${name}: ${brief(actual)}, expected ${wanted ? '' : 'not '}${brief(expected)}`,
      actual: brief(actual),
      expected: brief(expected),
      operator: name,
      stackStartFn: assert[name],
    });
  };
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

export const { act, createElement } = await import('react');
const { createRoot: createReactRoot } = await import('react-dom/client');

/** The page's React root, or null. A test or harness makes it and stores it with `setRoot`. */
export let root = null;

// Whether the root stored is still mounted: it says so itself when it is unmounted.
let mounted = false;

/**
 * Stores the page's React root, so it is unmounted after the test. A root stored over one that
 * is still mounted would leave that one mounted for good: its timers keep the test's process
 * alive, so the test passes and its file never ends. That fails here, at once.
 */
export function setRoot(value) {
  assert.ok(
    !value || !mounted || value === root,
    'A page is still mounted. Unmount it before mounting another (`await unmount()`, or `root.unmount()` inside `act`), or open the new one with `freshRoot`: a root that is dropped stays mounted, and its timers keep the test file from ever ending.',
  );
  if (value === root) return value;
  if (value) {
    const leave = value.unmount.bind(value);
    value.unmount = () => {
      if (root === value) mounted = false;
      return leave();
    };
  }
  root = value;
  mounted = !!value;
  return value;
}

/**
 * Makes the page's React root with `make` and stores it, leaving first a page that is still open
 * (`unmount`): how a harness opens its page, so a test may open it twice.
 */
export async function freshRoot(make = createRoot) {
  if (mounted) await unmount();
  return setRoot(make(container()));
}

/** The element React renders into. */
export const container = () => document.getElementById('root');

/**
 * Whether the `hidden` class switches an element off: its own, or that of an element around it.
 * A panel closed by default carries it with a class that shows it again from a large screen up.
 */
export const classHidden = (element) => !!element.closest('.hidden');

// The clock's own timer, taken before a test can replace the timers with its mock.
const waitFor = globalThis.setTimeout;
const stopWaiting = globalThis.clearTimeout;

/**
 * Runs `move`, which sends the browser Back or Forward, and waits until it has arrived: the
 * page hears of it a task later. For the browser's own buttons call it with nothing else,
 * `travel(() => window.history.back())`; for a Back on the screen, with the click. A move the
 * app holds for the leave prompt is undone by a second one: wait for that with `settled()`.
 */
export async function travel(move) {
  await act(async () => {
    const arrived = new Promise((resolve, reject) => {
      const late = waitFor(() => reject(new Error('The browser went neither Back nor Forward')), 1000);
      window.addEventListener(
        'popstate',
        () => {
          stopWaiting(late);
          resolve();
        },
        { once: true },
      );
    });
    move();
    await arrived;
  });
}

/**
 * Waits until the history has followed what is open: the app's own moves come a moment after. On a
 * phone wait before a Back too, or it is pressed before what just opened has its entry.
 */
export const settled = () => act(() => new Promise((resolve) => waitFor(resolve, 40)));

// What is built from the app is loaded from here on, after React: a build sets NODE_ENV, and React
// loaded on both sides of it would be two builds of React that do not work together.

// A saved text names the areas of its work by a mark, and is drawn with their numbers in its place.
// The mark is the app's own, read where the app defines it. It is never drawn: whatever the page
// says with it, in its words, in what is read out or in a field, is kept here until the test ends.
const { AREA_MARK } = await loadModule('src/domain/activities/areaMark.ts', 'dom-area-mark');

const marked = [];

const noteMark = (text, where) => {
  if (typeof text === 'string' && text.includes(AREA_MARK)) marked.push(`${where}: ${text.trim().slice(0, 120)}`);
};

const noteElement = (element) => {
  for (const { name, value } of element.attributes) noteMark(value, `${element.localName} ${name}`);
  if (element.matches('input, textarea')) noteMark(element.value, `${element.localName} value`);
};

const noteOne = (node) => {
  if (node.nodeType === window.Node.TEXT_NODE) noteMark(node.data, 'text');
  if (node.nodeType === window.Node.ELEMENT_NODE) noteElement(node);
};

// A node that came into the page, with all it holds.
const noteNode = (node) => {
  noteOne(node);
  if (node.nodeType !== window.Node.ELEMENT_NODE) return;
  const inside = document.createTreeWalker(node, window.NodeFilter.SHOW_ELEMENT | window.NodeFilter.SHOW_TEXT);
  while (inside.nextNode()) noteOne(inside.currentNode);
};

const noteChanges = (changes) => {
  for (const { type, target, attributeName, addedNodes } of changes) {
    if (type === 'characterData') noteMark(target.data, 'text');
    if (type === 'attributes') noteMark(target.getAttribute(attributeName), `${target.localName} ${attributeName}`);
    addedNodes.forEach(noteNode);
  }
};

const markWatch = new window.MutationObserver(noteChanges);
markWatch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });

/**
 * Where the page said the mark of the area numbers since this was last asked, each with the text
 * around it: a text node, an attribute, or what a field holds now. Asking empties the list.
 */
export function drawnMarks() {
  noteChanges(markWatch.takeRecords());
  // A field React changed holds its text as a property, which no change of the page tells of.
  for (const field of document.querySelectorAll('input, textarea')) noteMark(field.value, `${field.localName} value`);
  return [...new Set(marked.splice(0))];
}

// The app's own factory, so a test reads under the app's policy.
const { createQueryClient } = await loadModule('src/app/queryClient.ts', 'dom-query-client');

let queryClient = null;

/**
 * The test's store of loaded data: made as the app makes it, with retries off so a failed read
 * shows at once, and a new one for each test.
 */
export const queries = () => (queryClient ??= createQueryClient({ retries: false }));

/** `element` under the test's store of loaded data. */
export const withQueries = (element) => createElement(QueryClientProvider, { client: queries() }, element);

/**
 * Puts `data` in the test's store as the catalogue's translations, already read: for a test of
 * the real translation repository. A test on stand-ins sets the fixture's `translations`.
 */
export const seedTranslations = (data) => queries().setQueryData(['catalogue', 'translations'], data);

/**
 * Marks everything in the test's store out of date, as a save does: what is on screen is read
 * again, from the fixture as the test has changed it.
 */
export const readAgain = () => act(async () => queries().invalidateQueries());

/**
 * A React root in `container` whose screens read under the test's store of loaded data, as
 * every signed-in screen of the app does.
 */
export function createRoot(container) {
  const root = createReactRoot(container);
  return { render: (element) => root.render(withQueries(element)), unmount: () => root.unmount() };
}

/** Renders `element` into the page, making a React root first if there is none. */
export async function render(element) {
  if (!root) setRoot(createRoot(container()));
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

/** Whether a sheet shows as a page of its own, under a page's header, as a full one does on a phone. */
export const shownAsPage = (dialog) => !!dialog.querySelector(':scope > div > section > [data-page-header]');

/** The Undo message as a person sees it, the text with its Undo button, or null when none shows. */
export const undoToast = () =>
  [...document.querySelectorAll('[aria-live="polite"] ~ button')].find((item) => item.textContent === 'Undo')
    ?.parentElement ?? null;

/**
 * Whether a shown live region (`aria-live`, `status` or `alert`) says something matching `pattern`:
 * what a screen reader announces, including text shown only to it.
 */
export const announced = (pattern) =>
  [...document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')].some(
    (item) => !item.closest('[hidden]') && pattern.test(item.textContent),
  );

/** What the disclosure titled `title` says under its title, inside `within`. */
export function disclosureNote(title, within = document) {
  const summary = [...within.querySelectorAll('summary')].find((item) => item.textContent.startsWith(title));
  if (!summary) throw new Error(`No disclosure titled "${title}"`);
  return summary.textContent.slice(title.length);
}

/** The crop ideas marked as in the draft already inside `within`, by name. */
export function plannedIdeas(within = document, mark = 'Already in the draft') {
  return [...within.querySelectorAll('article')]
    .filter((idea) => idea.querySelector('summary').textContent.includes(mark))
    .map((idea) => idea.getAttribute('aria-label'));
}

/**
 * Unmounts the page's React root and drops the store of loaded data, as when a person leaves
 * the app: what is mounted next reads everything again.
 */
export async function unmount() {
  if (root) await act(async () => root.unmount());
  setRoot(null);
  // Also stops the timers that would keep each query, and the test process, for minutes.
  queryClient?.clear();
  queryClient = null;
}

afterEach(async () => {
  const marks = drawnMarks();
  await unmount();
  window.localStorage.clear();
  window.sessionStorage.clear();
  // The next test starts at the app's plain address, on a new last entry: the entries an earlier
  // test left ahead of it (after a Back) go, so an entry the next test adds is one more. The
  // entries behind stay: jsdom cannot drop them.
  window.history.pushState(null, '', '/');
  // A screen that reached Supabase without a stand-in would otherwise show a lost connection.
  const unstubbed = globalThis.__mycoUnstubbedCalls ?? [];
  globalThis.__mycoUnstubbedCalls = [];
  assert.deepEqual(unstubbed, [], 'every Supabase call of the test has a stand-in');
  assert.deepEqual(marks, [], 'a saved text is drawn with the numbers of its areas, never with their mark');
});

after(() => {
  dom.window.close();
  cleanupModules();
});

function emulateMedia(matches) {
  const previous = window.matchMedia;
  window.matchMedia = (query) => ({ matches: matches(query), addEventListener() {}, removeEventListener() {} });
  return () => {
    window.matchMedia = previous;
  };
}

/** Makes the page a phone's from the next render on; answers how to undo it. */
export const emulatePhone = () => emulateMedia((query) => query.startsWith('(max-width: 639px)'));

/**
 * Makes the page a tablet's, wider than a phone's and narrower than a computer's, from the next
 * render on: a side panel is closed until it is asked for. Answers how to undo it.
 */
export const emulateTablet = () => emulateMedia(() => false);

/** The crops the open crop field offers. */
export const cropOptions = () => [...document.querySelectorAll('[role="listbox"] [role="option"]')];

/** Finds the crop `label` in the crop field `id` and chooses it. */
export async function pickCrop(id, label) {
  const input = document.getElementById(id);
  // Pressed first: typing the crop already shown changes nothing, and the open list offers it.
  await act(async () => input.click());
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(input, label);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  const option = cropOptions().find((item) => item.firstChild.textContent === label);
  if (!option) throw new Error(`The crop field ${id} does not offer ${label}`);
  await act(async () => option.click());
}

/** Chooses the cultivar `label` in the cultivar field `id`: "Unspecified cultivar" is the crop alone. */
export async function pickCultivar(id, label) {
  const select = document.getElementById(id);
  const option = [...select.options].find((item) => item.textContent === label);
  if (!option || select.disabled) throw new Error(`The cultivar field ${id} does not offer ${label}`);
  await act(async () => {
    select.value = option.value;
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
}
