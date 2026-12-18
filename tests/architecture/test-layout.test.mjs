/*
 * Tests are grouped by what they need to run, then by app area:
 *   unit         pure functions, nothing but Node
 *   ui           React components and hooks, repositories replaced by stand-ins
 *   repository   repositories against a Supabase client with mocked HTTP
 *   database     migrations, row security and RPCs in PGlite, by migration
 *   architecture static rules about the code
 * These checks keep a file's folder true to what the file does.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const files = readdirSync('tests', { recursive: true })
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => path.endsWith('.test.mjs'));

// What a file imports, a module imported only for what it sets up included.
const imports = (path) =>
  [...readFileSync(`tests/${path}`, 'utf8').matchAll(/(?:\bfrom\s+|\bimport\(\s*|^import\s+)'([^']+)'/gm)].map(
    (match) => match[1],
  );

const folders = (path) =>
  readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

const migrationAreas = readdirSync('db/migrations').map((name) =>
  name.replace(/^\d+_|\.sql$/g, '').replaceAll('_', '-'),
);

const inCategory = (paths, category) => paths.filter((path) => path.startsWith(`${category}/`));
const areasOf = (paths, category) => [...new Set(inCategory(paths, category).map((path) => path.split('/')[1]))];

// Files outside a category, or outside an area of one.
const misplaced = (paths) =>
  paths.filter(
    (path) =>
      !/^(unit|ui|repository|database)\/[a-z-]+\/[a-z-]+\.test\.mjs$/.test(path) &&
      !/^architecture\/[a-z-]+\.test\.mjs$/.test(path),
  );

// Areas whose name is not that of the source they cover: a migration for the
// database tests, a domain folder for the unit tests, a feature folder for the rest.
function unknownAreas(paths, { migrations, domains, features }) {
  const known = { database: migrations, unit: domains, ui: features, repository: features };
  return Object.entries(known).flatMap(([category, names]) =>
    areasOf(paths, category)
      .filter((area) => !(category !== 'database' && area === 'shared') && !names.includes(area))
      .map((area) => `${category}/${area}`),
  );
}

// Files that import another category's harness, or a category's files that miss their own.
function harnessProblems(paths, importsOf) {
  const browser = ['jsdom'];
  const database = ['support/database.mjs'];
  // A file split from a larger one gets React through the harness it shares with its siblings.
  const react = ['react', 'support/ui/'];
  const supabase = ['@supabase/supabase-js'];
  const uses = (path, parts) => importsOf(path).some((source) => parts.some((part) => source.includes(part)));
  const forbidden = {
    unit: [...browser, ...database, ...react, ...supabase, 'support/editor.mjs'],
    ui: database,
    repository: [...browser, ...database, 'support/ui/'],
    database: [...browser, 'support/ui/'],
  };
  const required = { ui: react, database };
  return paths.flatMap((path) => {
    const category = path.split('/')[0];
    return [
      ...(forbidden[category] && uses(path, forbidden[category]) ? [`${path} imports another category's harness`] : []),
      ...(required[category] && !uses(path, required[category]) ? [`${path} does not import its harness`] : []),
    ];
  });
}

test('every test file sits in a category, and outside architecture in an area of it', () => {
  assert.deepEqual(misplaced(files), []);
});

test('a test area carries the name of the source area it covers', () => {
  const sources = { migrations: migrationAreas, domains: folders('src/domain'), features: folders('src/features') };
  assert.deepEqual(unknownAreas(files, sources), []);
});

test(
  "a unit test's area may be a feature folder, for a feature's pure module",
  {
    todo: 'red: a unit test may only take a domain folder for its area (Stage 6)',
  },
  () => {
    const paths = ['unit/garden-workspace/workspace-model.test.mjs', 'unit/planner/rows.test.mjs'];
    assert.deepEqual(unknownAreas(paths, { migrations: [], domains: ['layout'], features: ['garden-workspace'] }), [
      'unit/planner',
    ]);
  },
);

test('each category uses its own harness and no other', () => {
  assert.deepEqual(harnessProblems(files, imports), []);
});

test('the layout checks catch a misplaced file, an unknown area and a wrong harness', () => {
  const probe = {
    'unit/layout/Geometry.test.mjs': [],
    'unit/planner/rows.test.mjs': [],
    'database/nowhere/rows.test.mjs': ['../../support/database.mjs'],
    'ui/layout-editor/bed.test.mjs': [],
    'repository/notes/notes.test.mjs': ['../../support/ui/workspace.mjs'],
    'unit/layout/canvas.test.mjs': ['jsdom'],
  };
  const paths = Object.keys(probe);
  assert.deepEqual(misplaced(paths), ['unit/layout/Geometry.test.mjs']);
  assert.deepEqual(
    unknownAreas(paths, { migrations: ['gardens'], domains: ['layout'], features: ['notes', 'layout-editor'] }),
    ['database/nowhere', 'unit/planner'],
  );
  assert.deepEqual(
    harnessProblems(paths, (path) => probe[path]),
    [
      'ui/layout-editor/bed.test.mjs does not import its harness',
      "repository/notes/notes.test.mjs imports another category's harness",
      "unit/layout/canvas.test.mjs imports another category's harness",
    ],
  );
});
