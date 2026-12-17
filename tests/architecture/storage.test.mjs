/*
 * What the browser keeps between visits goes through one typed module per concern: the
 * theme, the open garden of this tab, the stored planner rows. No other file touches
 * local or session storage, or listens for its changes.
 * See docs/code-style.md, "State".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

const browserStorage = /\b(?:localStorage|sessionStorage)\b|addEventListener\(\s*['"]storage['"]/;

/** The files that touch the browser's storage, sorted. */
export function storageUses(files = sourceFiles(), read = readSource) {
  return files.filter((path) => browserStorage.test(read(path)));
}

// One module for each thing that is stored. A new concern gets a module of its own and a line here.
const storageModules = [
  'src/features/gardens/utils/workspaceSession.ts',
  'src/features/planning/utils/draftPlanStorage.ts',
  'src/shared/theme/theme.ts',
];

test('only the storage modules touch the browser storage', () => {
  assert.deepEqual(storageUses(), storageModules, 'Read and write what is stored through its module.');
});

test('the check catches local storage, session storage and a storage listener', () => {
  const files = {
    'src/a.ts': "window.localStorage.getItem('theme');",
    'src/b.ts': "sessionStorage.setItem('garden', id);",
    'src/c.ts': "window.addEventListener('storage', update);",
    'src/d.ts': "const bucket = client.storage.from('photos'); const kind = 'storage';",
  };
  assert.deepEqual(
    storageUses(Object.keys(files), (path) => files[path]),
    ['src/a.ts', 'src/b.ts', 'src/c.ts'],
  );
});
