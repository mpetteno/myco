/*
 * Where the person is lives in the address, and one module reads and writes it: only the
 * navigation module touches the browser's history and location.
 *
 * "location" and "history" are also words of this app (a garden's place, the history of a
 * bed, a garden `document` and its `location`), so the check matches the browser's objects only:
 * `window.history`, `window.location`, `document.URL`, a bare `history.` or `location.`, and
 * `document.location.`, before one of the browser's own members, and `popstate`.
 * See docs/code-style.md, "State".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

const browserAddress = new RegExp(
  [
    String.raw`\b(?:window|globalThis|self)\.(?:history|location)\b`,
    String.raw`\bdocument\.URL\b`,
    String.raw`(?<![.\w$])history\.(?:pushState|replaceState|back|forward|go|state)\b`,
    String.raw`(?:(?<![.\w$])|\bdocument\.)location\.(?:href|pathname|search|hash|origin|host|hostname|port|protocol|assign|replace|reload)\b`,
    String.raw`['"]popstate['"]`,
  ].join('|'),
);

/** The files that touch the browser's history or location, sorted. */
export function addressUses(files = sourceFiles(), read = readSource) {
  return files.filter((path) => browserAddress.test(read(path)));
}

// The module that owns the address.
const navigationModule = ['src/shared/navigation/addressStore.ts'];

test('only the navigation module touches the browser history and location', () => {
  assert.deepEqual(addressUses(), navigationModule, 'Go through the navigation module (useAddress and its hooks).');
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

test("the check catches the document's location and address, and the host of a bare location", () => {
  const files = {
    'src/a.ts': "if (document.location.pathname.startsWith('/g/')) show();",
    'src/b.ts': "document.location.assign('/catalogue');",
    'src/c.ts': 'const address = document.URL;',
    'src/d.ts': 'const local = location.hostname === "localhost";',
    // A garden document's place is the app's own.
    'src/e.ts': 'const region = garden.location.hostname; if (!valid(document.location)) refuse();',
  };
  assert.deepEqual(
    addressUses(Object.keys(files), (path) => files[path]),
    ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/d.ts'],
  );
});
