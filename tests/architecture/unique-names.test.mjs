/*
 * No two files of src export the same name, whatever each one is: an import suggestion offers
 * both, and the type checker notices the wrong one only when the shapes differ. This test
 * reads the exports of src and names those that two files declare. The names in `sharedNames`
 * were there when the check began and may only go.
 * See docs/code-style.md, "Files and names".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;

const declared =
  /^export (?:declare |abstract )*(?:async )?(?:const|let|var|function|class|type|interface)(?:\* ?| )(\w+)/gm;

// A name passed on from another file, or listed apart from its declaration: the check above would not see it.
const passedOn = /^export (?:type )?(?:\{|\*).*/gm;

// Rename one of each pair, then take its name off this list.
const sharedNames = [
  'BedAdvice',
  'BedLeave',
  'CalendarActivity',
  'CalendarFilterFields',
  'CalendarFilterValues',
  'CalendarFilters',
  'CalendarSource',
  'CalendarStatus',
  'ComposterDetails',
  'CropEditor',
  'CropIdentity',
  'Field',
  'InspectionCommands',
  'InspectionScreen',
  'PlantOutcome',
  'SeedMixtureForm',
  'SeedbedChange',
  'WorkCalendar',
  'WorkspaceNavigation',
  'addressOf',
  'calendarActivities',
  'targetKey',
];

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

const readAll = (paths) => Object.fromEntries(paths.map((path) => [path, readFileSync(join(root, path), 'utf8')]));

/** The names two files or more export, each with its files, given the text of every file in src by path. */
export function namesExportedTwice(files = readAll(sources(join(root, 'src')))) {
  const byName = Map.groupBy(
    Object.entries(files).flatMap(([path, text]) =>
      [...new Set([...text.matchAll(declared)].map(([, name]) => name))].map((name) => ({ name, path })),
    ),
    ({ name }) => name,
  );
  return [...byName]
    .filter(([, places]) => places.length > 1)
    .map(([name, places]) => ({ name, paths: places.map(({ path }) => path) }))
    .toSorted((first, second) => (first.name < second.name ? -1 : 1));
}

test('no two files of src export the same name', () => {
  const shared = namesExportedTwice();
  assert.deepEqual(
    shared.filter(({ name }) => !sharedNames.includes(name)),
    [],
    'Name one of them for what sets it apart: a type of state `…State`, a component by what it draws.',
  );
  assert.deepEqual(
    sharedNames.filter((name) => !shared.some((item) => item.name === name)),
    [],
    'These names are exported once now: take them off the list.',
  );
});

test('a file of src exports only what it declares, where it declares it', () => {
  const lines = Object.entries(readAll(sources(join(root, 'src')))).flatMap(([path, text]) =>
    [...text.matchAll(passedOn)].map(([line]) => `${path}: ${line}`),
  );
  assert.deepEqual(lines, [], 'Import the name from the file that declares it.');
});

test('the check reads every kind of export, and counts a value and its type in one file once', () => {
  const files = {
    'src/a.ts': 'export type Bed = {};\nexport const kinds = [];\nexport type Kind = 1;\nexport const Kind = 1;\n',
    'src/b.tsx': 'export function Bed() {}\nconst kinds = [];\n',
    'src/c.ts': 'export async function load() {}\nexport abstract class Store {}\n',
    'src/d.ts': 'export interface load {}\nexport function* Store() {}\n',
  };
  assert.deepEqual(namesExportedTwice(files), [
    { name: 'Bed', paths: ['src/a.ts', 'src/b.tsx'] },
    { name: 'Store', paths: ['src/c.ts', 'src/d.ts'] },
    { name: 'load', paths: ['src/c.ts', 'src/d.ts'] },
  ]);
});
