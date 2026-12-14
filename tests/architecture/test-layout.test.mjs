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

const inCategory = (category) => files.filter((path) => path.startsWith(`${category}/`));

const imports = (path) =>
  [...readFileSync(`tests/${path}`, 'utf8').matchAll(/(?:\bfrom\s+|\bimport\(\s*)'([^']+)'/g)].map((match) => match[1]);

// The files of a category that import something whose path contains one of `parts`.
const importing = (category, parts) =>
  inCategory(category).filter((path) => imports(path).some((source) => parts.some((part) => source.includes(part))));

test('every test file sits in a category, and outside architecture in an area of it', () => {
  const misplaced = files.filter(
    (path) =>
      !/^(unit|ui|repository|database)\/[a-z-]+\/[a-z-]+\.test\.mjs$/.test(path) &&
      !/^architecture\/[a-z-]+\.test\.mjs$/.test(path),
  );
  assert.deepEqual(misplaced, []);
});

test('database tests are grouped by the migration they exercise', () => {
  const migrations = readdirSync('db/migrations').map((name) => name.replace(/^\d+_|\.sql$/g, '').replaceAll('_', '-'));
  const areas = [...new Set(inCategory('database').map((path) => path.split('/')[1]))];
  assert.deepEqual(
    areas.filter((area) => !migrations.includes(area)),
    [],
  );
});

test('a test area carries the name of the source area it covers', () => {
  const folders = (path) =>
    readdirSync(path, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  const areas = (category) => [...new Set(inCategory(category).map((path) => path.split('/')[1]))];
  const unknown = (category, known) => areas(category).filter((area) => ![...known, 'shared'].includes(area));
  assert.deepEqual(unknown('unit', folders('src/domain')), []);
  assert.deepEqual(unknown('ui', folders('src/features')), []);
  assert.deepEqual(unknown('repository', folders('src/features')), []);
});

test('each category uses its own harness and no other', () => {
  const browser = ['jsdom'];
  const database = ['support/database.mjs'];
  // A file split from a larger one gets React through the harness it shares with its siblings.
  const react = ['react', 'support/ui/'];
  const supabase = ['@supabase/supabase-js'];
  assert.deepEqual(importing('unit', [...browser, ...database, ...react, ...supabase, 'support/editor.mjs']), []);
  assert.deepEqual(importing('ui', react), inCategory('ui'));
  assert.deepEqual(importing('ui', database), []);
  assert.deepEqual(importing('repository', [...browser, ...database, 'support/ui/']), []);
  assert.deepEqual(importing('database', database), inCategory('database'));
  assert.deepEqual(importing('database', [...browser, 'support/ui/']), []);
});
