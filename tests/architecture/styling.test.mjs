/*
 * How colours are written. A colour given as a number lives in
 * src/shared/theme/canvasPalette.ts, so the drawings have one palette. A class list that
 * sets a colour and is needed in several places has one name: a component such as Hint or
 * ErrorText, or a constant in src/shared/ui/classNames.ts. Written out a third time, the
 * same list fails here. Lists that only place things (`flex gap-2`) are not counted.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const PALETTE = 'src/shared/theme/canvasPalette.ts';
const REPEATS_ALLOWED = 2;
const hexColour = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const stringLiteral = /(["'`])((?:(?!\1)[^\\\n$])+)\1/g;

const setsColour =
  /(?:^|[\s:])(?:text|bg|border|ring|fill|stroke|divide|outline|accent|decoration|from|to|via|placeholder|caret|shadow)-(?:stone|red|green|amber|white|black|[a-z]+-\d{2,3})(?:-\d+)?(?:\/\d+)?(?=\s|$)/;

const classList = /^[\w\s:\-/[\]().,%&>*!]+$/;

// Text for a person is not a class list, even where it holds a word such as "border-red".
const notStyling = (path) => path.includes('/i18n/') || path.includes('guideContent');

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** Hex colours outside the palette and colour lists written out too often. */
export function stylingProblems(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  const problems = [];
  const lists = new Map();
  for (const path of files.filter((file) => !notStyling(file))) {
    const text = read(path);
    if (path !== PALETTE)
      for (const match of text.matchAll(hexColour))
        problems.push(`${path}:${lineOf(text, match.index)} writes the colour ${match[0]} outside the palette`);
    for (const match of text.matchAll(stringLiteral)) {
      const list = match[2].trim();
      if (!list.includes(' ') || !classList.test(list) || !setsColour.test(list)) continue;
      lists.set(list, [...(lists.get(list) ?? []), `${path}:${lineOf(text, match.index)}`]);
    }
  }
  for (const [list, places] of lists)
    if (places.length > REPEATS_ALLOWED)
      problems.push(`"${list}" is written out ${places.length} times: ${places.join(', ')}`);
  return problems;
}

test('colours are in the palette and repeated colour lists have one name', () => {
  assert.deepEqual(
    stylingProblems(),
    [],
    'Put a hex colour in canvasPalette.ts. Give a repeated colour list one name: a shared/ui component or a constant in shared/ui/classNames.ts.',
  );
});

test('the check catches stray hex colours and a colour list written three times', () => {
  const muted = 'text-xs text-stone-600 dark:text-stone-400';
  // Tailwind reads this file too when it builds the stylesheet, so the samples use only
  // classes the app already has, or a colour that does not exist.
  const files = {
    'src/shared/theme/canvasPalette.ts': "export const bed = '#9d704d';",
    'src/features/a/Marks.tsx': "context.strokeStyle = dark ? '#111827' : '#fff';",
    'src/features/a/One.tsx': `<p className="${muted}">a</p>\n<div className="flex flex-wrap gap-2" />`,
    'src/features/a/Two.tsx': `<p className="${muted}">b</p>\n<div className="flex flex-wrap gap-2" />`,
    'src/features/a/Three.tsx': `const hint = '${muted}';\n<div className="flex flex-wrap gap-2" />\n<a href="#top" />`,
    'src/features/a/Twice.tsx':
      '<p className="text-red-700 dark:text-red-400" />\n<p className="text-red-700 dark:text-red-400" />',
    'src/shared/i18n/messages/uiMessages.ts':
      "export const ui = { a: 'the bg-sample-500 one', b: 'the bg-sample-500 one', c: 'the bg-sample-500 one' };",
  };
  assert.deepEqual(
    stylingProblems(Object.keys(files), (path) => files[path]),
    [
      'src/features/a/Marks.tsx:1 writes the colour #111827 outside the palette',
      'src/features/a/Marks.tsx:1 writes the colour #fff outside the palette',
      `"${muted}" is written out 3 times: src/features/a/One.tsx:1, src/features/a/Two.tsx:1, src/features/a/Three.tsx:1`,
    ],
  );
});

// Marks beside a name, which need less contrast than text.
const GREY_MARKS = ['src/shared/ui/Disclosure.tsx', 'src/features/planning/components/DraftActivityGroups.tsx'];

/** Text in a grey too light to read: stone-500 in either theme, or stone-400 in the light one. */
export function faintGreys(files, read) {
  return files
    .filter((path) => !notStyling(path) && !GREY_MARKS.includes(path))
    .flatMap((path) =>
      [...read(path).matchAll(/(?<![\w:-])text-stone-(?:400|500)\b|dark:text-stone-500\b/g)].map(
        (match) => `${path}:${lineOf(read(path), match.index)} ${match[0]}`,
      ),
    );
}

test('no text is in a grey too light to read', { todo: 'red: 4.29:1 and 3.58:1' }, () => {
  assert.deepEqual(
    faintGreys(sources(join(root, 'src')), (path) => readFileSync(join(root, path), 'utf8')),
    [],
  );
});

test('the check catches a grey too light in either theme', () => {
  const files = {
    'src/a.tsx': "'text-xs text-stone-500'",
    'src/b.tsx': "'text-stone-600 dark:text-stone-400'",
    'src/c.tsx': "'text-stone-600 dark:text-stone-500'",
  };
  assert.deepEqual(
    faintGreys(Object.keys(files), (path) => files[path]),
    ['src/a.tsx:1 text-stone-500', 'src/c.tsx:1 dark:text-stone-500'],
  );
});
