/*
 * Comments are few, so each one has to be true. Four things are checked.
 *
 * - A logic file starts with a header: one plain block comment that says what the module
 *   owns and its main rule. Logic files are the `.ts` files of `src`, the Edge Functions
 *   and the scripts. A component (`.tsx`) has no header: its name and props say what it is.
 * - A comment on an export is a doc comment, which an editor shows wherever the export is
 *   used. A line comment is for everything that hover does not show.
 *   scripts/lint/file-layout.mjs checks the same in every file, and fixes it.
 * - A file that a comment names exists, and so does a heading of the docs that it quotes:
 *   `See docs/areas.md, "Row patterns".` A file that moves takes its mentions with it.
 * - Code kept only for compatibility says when it goes, `@deprecated reason. Remove
 *   when condition.`, and docs/follow-ups.md names its file.
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url).pathname;
const self = relative(root, fileURLToPath(import.meta.url));
const readSource = (path) => readFileSync(join(root, path), 'utf8');

function sources(directory, pattern) {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sources(path, pattern);
    return pattern.test(entry.name) ? [path] : [];
  });
}

const logicFiles = () => [
  ...sources('src', /(?<!\.d)\.ts$/),
  ...sources('supabase/functions', /\.ts$/),
  ...sources('scripts', /\.(?:mjs|js|ts)$/),
];

const commentedFiles = () =>
  ['src', 'tests', 'scripts', 'supabase/functions']
    .flatMap((directory) => sources(directory, /\.(?:tsx?|mjs|js)$/))
    .filter((path) => path !== self);

// A line that instructs a tool. It is not a comment for the reader and stays as it is.
const directive = /^\/\/ ?(?:oxlint-|eslint-|@ts-|deno-)/;
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

/** Logic files that do not start with a plain block comment as header. A doc comment or an instruction to a tool is not one. */
export function missingHeaders(paths = logicFiles(), read = readSource) {
  return paths.filter((path) => {
    const first = read(path)
      .replace(/^#!.*\n/, '')
      .split('\n', 1)[0];
    return !/^\/\*(?!\*)/.test(first) || /^\/\* ?(?:oxlint-|eslint-)/.test(first);
  });
}

/** Line comments placed on an export, where a doc comment belongs, as `path:line`. The header is not one. */
export function lineCommentsOnExports(paths = sources('src', /\.tsx?$/), read = readSource) {
  return paths.flatMap((path) => {
    const lines = read(path).split('\n');
    return lines.flatMap((line, row) => {
      if (!line.startsWith('export ') || !lines[row - 1]?.startsWith('//') || directive.test(lines[row - 1])) return [];
      const first = lines.findLastIndex((other, at) => at < row && !other.startsWith('//')) + 1;
      return first === 0 ? [] : [`${path}:${first + 1}`];
    });
  });
}

// The headings of a Markdown file, without their `#` marks.
function headings(markdown) {
  return markdown.split('\n').flatMap((line) => /^#{1,6} +(.+?)\s*$/.exec(line)?.[1] ?? []);
}

// A file of the repository as a comment names it. A path under `src` may leave `src/` out.
const namedPath = /(?<![\w@./-])(?:src|tests|scripts|supabase|db|docs|features|domain|shared|app)\/[\w./-]*\w\.[a-z]+/g;

/** Files and doc headings named in comments that do not exist, as `path:line what is wrong`. */
export function brokenReferences(
  paths = commentedFiles(),
  read = readSource,
  exists = (path) => existsSync(join(root, path)) || existsSync(join(root, 'src', path)),
  doc = (name) => readSource(join('docs', name)),
) {
  return paths.flatMap((path) => {
    const text = read(path);
    return [...text.matchAll(/\/\*[\s\S]*?\*\/|(?:^[ \t]*\/\/.*\n?)+/gm)].flatMap((comment) =>
      [...comment[0].matchAll(namedPath)].flatMap((match) => {
        const at = `${path}:${lineOf(text, comment.index + match.index)}`;
        if (!exists(match[0])) return [`${at} ${match[0]} does not exist`];
        // A quoted heading may continue on the next comment line.
        const heading = /^, "([^"]+)"/
          .exec(comment[0].slice(match.index + match[0].length))?.[1]
          .replaceAll(/\s*\n\s*(?:\/\/|\*)\s*/g, ' ');
        if (!heading || !match[0].startsWith('docs/')) return [];
        return headings(doc(match[0].slice('docs/'.length))).includes(heading)
          ? []
          : [`${at} ${match[0]} has no heading "${heading}"`];
      }),
    );
  });
}

// The rest of the comment that holds `index`: to the end of the block, or of the run of `//` lines.
function restOfComment(text, index) {
  const opened = text.lastIndexOf('/*', index);
  if (opened >= 0 && text.indexOf('*/', opened) > index) return text.slice(index, text.indexOf('*/', opened));
  const lines = text.slice(index).split('\n');
  const last = lines.findIndex((line, row) => row > 0 && !/^\s*\/\//.test(line));
  return lines.slice(0, last < 0 ? lines.length : last).join('\n');
}

/** Compatibility code that does not say when it goes, or that the follow-ups do not list. */
export function openEndedDeprecations(
  paths = commentedFiles(),
  read = readSource,
  followUps = readSource('docs/follow-ups.md'),
) {
  return paths.flatMap((path) => {
    const text = read(path);
    const marks = [...text.matchAll(/@deprecated\b/g)];
    const undated = marks
      .filter((mark) => !/\bRemove (?:when|once|after) \S/.test(restOfComment(text, mark.index)))
      .map((mark) => `${path}:${lineOf(text, mark.index)} @deprecated does not say when it can be removed`);
    const unlisted =
      marks.length && !followUps.includes(path.replace(/^src\//, ''))
        ? [`${path} has @deprecated code that docs/follow-ups.md does not name`]
        : [];
    return [...undated, ...unlisted];
  });
}

test('a logic file starts with a header', () => {
  assert.deepEqual(
    missingHeaders(),
    [],
    'Start the file with a /* … */ block: what the module owns, its main rule, and `See docs/x.md` where a doc covers it.',
  );
});

test('a comment on an export is a doc comment', () => {
  assert.deepEqual(lineCommentsOnExports(), [], 'Write `/** sentence */` above an export, so that it shows on hover.');
});

test('a file or a heading of the docs that a comment names exists', () => {
  assert.deepEqual(
    brokenReferences(),
    [],
    'Name the file by its path from the repository root, and a heading as `See docs/file.md, "Heading".`',
  );
});

test('compatibility code says when it can be removed', () => {
  assert.deepEqual(
    openEndedDeprecations(),
    [],
    'Write `@deprecated reason. Remove when condition.` and name the file in docs/follow-ups.md.',
  );
});

test('the checks catch a missing header, a line comment on an export, a dead reference and an open-ended deprecation', () => {
  const files = {
    'src/domain/layout/bed.ts': '/* A bed: a rectangle of the garden, in cm. */\n\nexport type Bed = { id: string };\n',
    'src/domain/layout/plot.ts':
      '// A plot, with the header written as line comments.\n\nexport type Plot = { id: string };\n',
    'src/domain/layout/garden.ts': "import type { Bed } from './bed';\n// A garden.\n",
    'src/shared/supabase/client.ts': '// oxlint-disable-next-line no-console\nconsole.log(1);\n',
    'src/shared/units/area.ts': '/** Square centimetres in a square metre. */\nexport const CM2_PER_M2 = 10_000;\n',
    'scripts/db/migrate.mjs': '#!/usr/bin/env node\n/*\n * Applies the migrations in order.\n */\n',
  };
  assert.deepEqual(
    missingHeaders(Object.keys(files), (path) => files[path]),
    [
      'src/domain/layout/plot.ts',
      'src/domain/layout/garden.ts',
      'src/shared/supabase/client.ts',
      'src/shared/units/area.ts',
    ],
  );

  const commented = {
    'src/domain/layout/bed.ts': [
      '/* A bed: a rectangle of the garden, in cm. */',
      'export type Bed = { id: string };',
      '',
      '// The smallest bed that can hold a row.',
      '// One grid step on each side.',
      'export const MIN_BED_CM = 10;',
      '/** The largest bed. */',
      'export const MAX_BED_CM = 10_000;',
      '// oxlint-disable-next-line no-magic-numbers -- the list is the definition',
      'export const steps = [5, 10];',
      '// Not exported, so a line comment is fine.',
      'const steps = 2;',
    ].join('\n'),
  };
  assert.deepEqual(
    lineCommentsOnExports(Object.keys(commented), (path) => commented[path]),
    ['src/domain/layout/bed.ts:4'],
  );

  const references = {
    'src/domain/layout/areaPlan.ts': [
      '// The plan of a bed. See docs/areas.md.',
      '// The rows are described in docs/areas.md, "Row',
      '// patterns", and nowhere else.',
      '// See docs/areas.md, "Row sections".',
      '/**',
      ' * See docs/planting.md, "Spacing".',
      ' */',
      '// tests/database/limits.test.mjs holds the two together, like features/notes/api/noteRepository.ts.',
      "throw new Error('Read docs/deployment.md first.');",
    ].join('\n'),
  };
  const docs = { 'areas.md': '# Areas\n\n## Row patterns\n\nText.\n' };
  assert.deepEqual(
    brokenReferences(
      Object.keys(references),
      (path) => references[path],
      (path) =>
        ['docs/areas.md', 'src/features/notes/api/noteRepository.ts'].includes(path.replace(/^(?!docs|src)/, 'src/')),
      (name) => docs[name],
    ),
    [
      'src/domain/layout/areaPlan.ts:4 docs/areas.md has no heading "Row sections"',
      'src/domain/layout/areaPlan.ts:6 docs/planting.md does not exist',
      'src/domain/layout/areaPlan.ts:8 tests/database/limits.test.mjs does not exist',
    ],
  );

  const deprecations = {
    'src/domain/catalogue/catalogueTransfer.ts': [
      '/** @deprecated Files from before the baseline. Remove when production has imported the catalogue. */',
      'export const oldFiles = true;',
      '// @deprecated Old notes are still read.',
      'export const oldNotes = true;',
      '// @deprecated Old titles are still shown.',
      '// Remove once every garden has been opened.',
      'export const oldTitles = true;',
    ].join('\n'),
    'src/domain/notes/notes.ts': '/** @deprecated Kept for one release. Remove after the next release. */\n',
  };
  assert.deepEqual(
    openEndedDeprecations(
      Object.keys(deprecations),
      (path) => deprecations[path],
      'Listed: `domain/catalogue/catalogueTransfer.ts`.',
    ),
    [
      'src/domain/catalogue/catalogueTransfer.ts:3 @deprecated does not say when it can be removed',
      'src/domain/notes/notes.ts has @deprecated code that docs/follow-ups.md does not name',
    ],
  );
});
