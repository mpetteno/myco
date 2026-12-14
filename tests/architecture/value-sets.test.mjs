/*
 * A set of values is a list of string literals with its type derived from it:
 * `export const noteCategories = [...] as const`. This test names the two other
 * ways of writing one, which the code does not use: an enum, and a class that
 * only holds static members. See docs/localization.md, "A value names its
 * message through a table".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const enumDeclaration = /^\s*(?:export\s+)?(?:declare\s+)?(?:const\s+)?enum\s+\w+/;
const staticMember = /^\s*(?:public\s+|private\s+|protected\s+)?static\s+(?:readonly\s+)?\w+/;

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

/** Enums and static class members in the given files, as `path:line what`. */
export function otherValueSets(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.flatMap((path) =>
    read(path)
      .split('\n')
      .flatMap((line, index) => [
        ...(enumDeclaration.test(line) ? [`${path}:${index + 1} declares an enum`] : []),
        ...(staticMember.test(line) ? [`${path}:${index + 1} declares a static member`] : []),
      ]),
  );
}

test('value sets are lists of literals, never enums or classes of static members', () => {
  assert.deepEqual(otherValueSets(), [], 'Write the set as an `as const` list and derive its type from the list.');
});

test('the check catches enums and static members', () => {
  const files = {
    'src/domain/x/kinds.ts': "export enum Kind {\n  Bed = 'bed',\n}\nexport const kinds = ['bed', 'area'] as const;",
    'src/domain/x/limits.ts': 'export class Limits {\n  static readonly MAX_AREAS = 12;\n}',
    'src/domain/x/model.ts': "const enumerated = kinds.map((kind) => kind);\nconst statically = 'static text';",
  };
  assert.deepEqual(
    otherValueSets(Object.keys(files), (path) => files[path]),
    ['src/domain/x/kinds.ts:1 declares an enum', 'src/domain/x/limits.ts:2 declares a static member'],
  );
});
