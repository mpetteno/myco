/*
 * Every file under src is reachable from src/main.tsx through its imports. A
 * file nothing reaches is code the app never runs: delete it, or import it
 * from the part that shows it. Declaration files are not imported, so they do
 * not count. See docs/follow-ups.md, "Stage 3. Delete unreachable code".
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const importPattern = /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;
const extensions = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [relative(root, path)] : [];
  });
}

function importedPath(path, specifier) {
  if (specifier.startsWith('@/')) return normalize(`src/${specifier.slice(2)}`);
  if (specifier.startsWith('.')) return normalize(join(dirname(path), specifier));
  return null;
}

/** The files of `files` that no chain of imports from `entry` reaches, sorted. */
export function unreachable(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
  entry = 'src/main.tsx',
) {
  const known = new Set(files);
  const resolve = (base) => extensions.map((extension) => base + extension).find((path) => known.has(path));
  const reached = new Set();
  const visit = (path) => {
    if (reached.has(path)) return;
    reached.add(path);
    for (const match of read(path).matchAll(importPattern)) {
      const base = importedPath(path, match[1]);
      const target = base && resolve(base);
      if (target) visit(target);
    }
  };
  visit(entry);
  return files.filter((path) => !reached.has(path)).sort();
}

test(
  'every file under src is reachable from src/main.tsx',
  { todo: 'red: three files nothing imports (Stage 3)' },
  () => {
    assert.ok(existsSync(join(root, 'src/main.tsx')));
    assert.deepEqual(unreachable(), [], 'Delete the file, or import it from the part of the app that uses it.');
  },
);

test('the walk follows alias, relative, re-export, type-only and dynamic imports', () => {
  const files = {
    'src/main.tsx': "import { App } from './app/App';",
    'src/app/App.tsx':
      "import { Screen } from '@/features/x/Screen';\nconst Lazy = await import('../features/x/Lazy');",
    'src/features/x/Screen.tsx': "export { part } from './part';\nimport type { Model } from '@/domain/model';",
    'src/features/x/part.ts': "import React from 'react';",
    'src/features/x/Lazy.tsx': '',
    'src/domain/model.ts': "import { unit } from '../shared/units';",
    'src/shared/units/index.ts': '',
    'src/features/x/Orphan.tsx': "import { part } from './part';",
    'src/shared/ui/Unused.tsx': '',
  };
  assert.deepEqual(
    unreachable(Object.keys(files), (path) => files[path]),
    ['src/features/x/Orphan.tsx', 'src/shared/ui/Unused.tsx'],
  );
});
