/*
 * Every file under src is reachable from src/main.tsx through its imports. A
 * file nothing reaches is code the app never runs: delete it, or import it
 * from the part that shows it. Declaration files are not imported, so they do
 * not count. See docs/follow-ups.md, "Stage 3. Delete unreachable code".
 *
 * The same holds one level down: a value a file exports is imported by another
 * file of src. One that only its own file uses loses the keyword. Types are not
 * counted: the guide asks for a named return type beside its function and for
 * a props type exported from its component's file, whoever imports them.
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, normalize, relative } from 'node:path';
import { test } from 'node:test';

import { parseSource, readSource, sourceFiles } from '../support/source-tree.mjs';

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

const valueDeclarations = ['FunctionDeclaration', 'VariableDeclaration', 'ClassDeclaration', 'TSEnumDeclaration'];

// The names a declaration gives: one, or one per declarator of a `const`.
const declaredNames = (declaration) =>
  declaration.type === 'VariableDeclaration'
    ? declaration.declarations.map((declarator) => declarator.id.name)
    : [declaration.id.name];

// What one file exports as values, and what it takes from other files of `known`, as `path#name`.
function exportsAndUses(path, program, resolve) {
  const exported = [];
  const used = [];
  for (const statement of program.body) {
    const target = statement.source ? resolve(importedPath(path, statement.source.value)) : undefined;
    const unreadable =
      statement.type === 'ExportAllDeclaration' ||
      statement.type === 'ExportDefaultDeclaration' ||
      (statement.type === 'ImportDeclaration' && statement.specifiers.some((item) => item.type !== 'ImportSpecifier'));
    // A whole module taken under one name hides which of its exports are used.
    if (unreadable && (target || !statement.source)) throw new Error(`${path}: write named imports and exports`);
    if (statement.type === 'ImportDeclaration' && target)
      used.push(...statement.specifiers.map((item) => `${target}#${item.imported.name}`));
    if (statement.type !== 'ExportNamedDeclaration') continue;
    if (valueDeclarations.includes(statement.declaration?.type)) exported.push(...declaredNames(statement.declaration));
    for (const item of statement.specifiers) {
      if (target) used.push(`${target}#${item.local.name}`);
      if (statement.exportKind !== 'type' && item.exportKind !== 'type') exported.push(item.exported.name);
    }
  }
  return { exported, used };
}

/** The values a file exports that no other file of `files` imports, as `path name`, sorted. */
export function unusedExports(files = sourceFiles(), read = readSource) {
  const known = new Set(files);
  const resolve = (base) => base && extensions.map((extension) => base + extension).find((path) => known.has(path));
  const perFile = files.map((path) => ({ path, ...exportsAndUses(path, parseSource(path, read(path)), resolve) }));
  const used = new Set(perFile.flatMap((file) => file.used.filter((use) => !use.startsWith(`${file.path}#`))));
  return perFile
    .flatMap(({ path, exported }) =>
      exported.filter((name) => !used.has(`${path}#${name}`)).map((name) => `${path} ${name}`),
    )
    .sort();
}

// Values that only tests import: a part a test drives by itself, or a function a stand-in must match.
const testSeams = [
  'src/domain/advice/suggestionEngine.ts monthInWindow',
  'src/domain/advice/suggestionEngine.ts rotationAdvice',
  'src/domain/catalogue/calendarMonths.ts normalizeWindows',
  'src/domain/catalogue/catalogue.ts validateSpacing',
  'src/domain/catalogue/catalogueTranslation.ts catalogueEntities',
  'src/domain/catalogue/catalogueTranslation.ts translatableCatalogueFields',
  'src/domain/layout/areaMeasurements.ts actualClearances',
  'src/domain/layout/areaPlan.ts areaLabel',
  'src/domain/layout/composter.ts findComposterPosition',
  'src/domain/layout/mulchEstimate.ts formatMulchQuantity',
  'src/domain/layout/resizeAreas.ts resizeAreas',
  'src/domain/layout/rowPattern.ts IN_ROW_SEQUENCES',
  'src/domain/seedbed/seedbed.ts MAX_CROP_KEY_LENGTH',
  'src/features/account/api/authRepository.ts toAppUser',
  'src/features/account/components/AuthServiceProvider.tsx AuthServiceProvider',
  'src/features/catalogue/products/api/groundRepository.ts loadGroundCatalogue',
  'src/features/composters/api/composterRepository.ts endOfInspectionDay',
  'src/features/layout-editor/mulch/utils/mulchRendering.ts mulchColor',
  'src/features/layout-editor/mulch/utils/mulchRendering.ts paintMulch',
  'src/features/layout-editor/planting/components/PlantingMarks.tsx plantColor',
];

// Values written ahead of the code that will use them: the planner-row reads and saves of Stage 4,
// which the planner takes up in Stage 6. A value added in one change and used in the next goes
// here for that time. Stage 6 empties this list.
const builtAhead = [
  'src/features/actual-state/api/draftRepository.ts loadDraftActivities',
  'src/features/actual-state/api/draftRepository.ts saveDraftActivities',
];

test('every file under src is reachable from src/main.tsx', () => {
  assert.ok(existsSync(join(root, 'src/main.tsx')));
  assert.deepEqual(unreachable(), [], 'Delete the file, or import it from the part of the app that uses it.');
});

test('every value a file exports is imported by another file of src', () => {
  assert.deepEqual(
    unusedExports(),
    [...testSeams, ...builtAhead].sort(),
    'Drop the export keyword, or import the value where it is used. A name that is imported now is deleted from its list.',
  );
});

test('the export check counts values, follows renames and re-exports, and leaves types alone', () => {
  const files = {
    'src/main.tsx': [
      "import { used as renamed, type Model } from './model';",
      'import {',
      '  listed,',
      "} from '@/shared/list';",
      "import React from 'react';",
    ].join('\n'),
    'src/model.ts': [
      'export function used(): void {}',
      'export function ownOnly(): void { used(); }',
      'export const first = 1, second = 2;',
      'export type Model = { id: string };',
      'export type Unused = { id: string };',
      "export { passed } from './shared/list';",
      'const hidden = 3;',
      'export { hidden as shown };',
    ].join('\n'),
    'src/shared/list.ts': [
      'export const listed = 1;',
      'export const passed = 2;',
      'export const alone = 3;',
      'export enum Kind { A }',
    ].join('\n'),
  };
  assert.deepEqual(
    unusedExports(Object.keys(files), (path) => files[path]),
    [
      'src/model.ts first',
      'src/model.ts ownOnly',
      'src/model.ts passed',
      'src/model.ts second',
      'src/model.ts shown',
      'src/shared/list.ts Kind',
      'src/shared/list.ts alone',
    ],
  );
  assert.throws(
    () => unusedExports(['src/a.ts', 'src/b.ts'], (path) => (path === 'src/a.ts' ? "import * as b from './b';" : '')),
    /src\/a\.ts: write named imports and exports/,
  );
});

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
