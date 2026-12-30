/*
 * A list a person reads is written by `formatList` (`src/shared/i18n/lists.ts`), which ends it
 * as the language does: "a, b, and c", «a, b e c». That file is the one place that builds an
 * `Intl.ListFormat`; a second one would be a second way of saying a list. This test names every
 * file of src that mentions the formatter.
 * See docs/code-style.md, "Values".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

// The formatter by its name, however it is reached: `new Intl.ListFormat(…)`, a type, or taken out of `Intl`.
const listFormatter = /\bListFormat\b/;

/** The files that mention the list formatter, sorted. */
export function listFormatUses(files = sourceFiles(), read = readSource) {
  return files.filter((path) => listFormatter.test(read(path)));
}

test('one place builds the formatter of lists', () => {
  assert.deepEqual(
    listFormatUses(),
    ['src/shared/i18n/lists.ts'],
    'Write the list with `formatList(items, locale)`; a new way of joining one is a style of `formatList`.',
  );
});

test('the check catches a formatter built, typed or taken out of Intl, and not a call of formatList', () => {
  const files = {
    'src/a.tsx': "const names = new Intl.ListFormat(locale, { type: 'conjunction' }).format(crops);",
    'src/b.ts':
      'export function names(format: Intl.ListFormat, crops: string[]): string {\n  return format.format(crops);\n}',
    'src/c.ts': 'const { ListFormat } = Intl;',
    'src/d.ts': "import { formatList } from '@/shared/i18n/lists';\nconst names = formatList(crops, locale);",
    'src/e.ts': "const names = crops.join(', ');\nconst day = new Intl.DateTimeFormat(locale).format(date);",
  };
  assert.deepEqual(
    listFormatUses(Object.keys(files), (path) => files[path]),
    ['src/a.tsx', 'src/b.ts', 'src/c.ts'],
  );
});
