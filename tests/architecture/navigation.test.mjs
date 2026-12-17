/*
 * Where the person is lives in the address, and one module reads and writes it: only the
 * navigation module touches the browser's history and location. The second list holds the
 * files that still do so themselves and may only shrink.
 *
 * "location" and "history" are also words of this app (a garden's place, the history of a
 * bed), so the check matches the browser's objects only: `window.history`, `window.location`,
 * a bare `history.` or `location.` before one of the browser's own members, and `popstate`.
 * See docs/code-style.md, "State".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

const browserAddress = new RegExp(
  [
    String.raw`\b(?:window|globalThis|self)\.(?:history|location)\b`,
    String.raw`(?<![.\w$])history\.(?:pushState|replaceState|back|forward|go|state)\b`,
    String.raw`(?<![.\w$])location\.(?:href|pathname|search|hash|origin|assign|replace|reload)\b`,
    String.raw`['"]popstate['"]`,
  ].join('|'),
);

/** The files that touch the browser's history or location, sorted. */
export function addressUses(files = sourceFiles(), read = readSource) {
  return files.filter((path) => browserAddress.test(read(path)));
}

// The module that owns the address.
const navigationModule = ['src/shared/navigation/addressStore.ts'];

// Files that still read or write the address themselves. The navigation module takes both over.
const outsideTheModule = [
  'src/features/account/components/AuthScreen.tsx',
  'src/features/notes/hooks/useNoteBrowserBack.ts',
];

test('only the navigation module touches the browser history and location', () => {
  assert.deepEqual(
    addressUses(),
    [...navigationModule, ...outsideTheModule].sort(),
    'Go through the navigation module. A file that no longer touches the address is deleted from the list.',
  );
});

test('the check catches the browser history and location, and leaves the app own words alone', () => {
  const files = {
    'src/a.ts': 'window.history.pushState(null, "", "/g/1");',
    'src/b.ts': 'history.replaceState(history.state, "");',
    'src/c.ts': 'const path = globalThis.location.pathname;',
    'src/d.ts': "window.addEventListener('popstate', read);",
    'src/e.ts': 'if (location.hash) location.reload();',
    'src/f.ts': 'const region = garden.location.region; const place = document.location;',
    'src/g.ts': 'const days = history.length; const last = bed.history.at(-1); record.history.back = 1;',
    'src/h.ts': 'const location = { region, altitude }; const history = [];',
  };
  assert.deepEqual(
    addressUses(Object.keys(files), (path) => files[path]),
    ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/d.ts', 'src/e.ts'],
  );
});
