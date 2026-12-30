/*
 * How constants are written: a single number has a name in capitals, with its unit
 * (`GRID_SIZE_CM`), and lives in the module of the thing it describes, so there is no
 * general `constants.ts`. Bare numbers in the domain are refused by the linter
 * (`no-magic-numbers` in .oxlintrc.json); this test covers what the linter does not.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const numberConstant = /^(?:export )?const ([A-Za-z_$][\w$]*)(?:: number)? = -?[\d_.]+(?:e-?\d+)?;/;
const capitals = /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;
const generalFile = /^constants?\.tsx?$/i;

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

/** Number constants not in capitals and general constants files, as `path:line what`. */
export function constantProblems(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.flatMap((path) => [
    ...(generalFile.test(basename(path)) ? [`${path} is a general constants file`] : []),
    ...read(path)
      .split('\n')
      .flatMap((line, index) => {
        const name = numberConstant.exec(line)?.[1];
        return name && !capitals.test(name) ? [`${path}:${index + 1} ${name} is a number not named in capitals`] : [];
      }),
  ]);
}

test('a number constant is named in capitals and lives with what it describes', () => {
  assert.deepEqual(
    constantProblems(),
    [],
    'Name a single value LIKE_THIS_CM, and declare it in the module of its concept.',
  );
});

test('the check catches camelCase numbers and general constants files', () => {
  const files = {
    'src/domain/layout/garden.ts': 'export const GRID_SIZE_CM = 5;\nexport const sides = [1, 2] as const;',
    'src/features/notes/api/noteRepository.ts': "const pageSize = 20;\nconst TABLE = 'notes';\nlet count = 0;",
    'src/shared/photos/preparePhoto.ts': 'const photoQuality: number = 0.82;\nconst MAX_EDGE_PX = 1_600;',
    'src/domain/constants.ts': 'export const MAX_AREAS = 12;',
  };
  assert.deepEqual(
    constantProblems(Object.keys(files), (path) => files[path]),
    [
      'src/features/notes/api/noteRepository.ts:1 pageSize is a number not named in capitals',
      'src/shared/photos/preparePhoto.ts:1 photoQuality is a number not named in capitals',
      'src/domain/constants.ts is a general constants file',
    ],
  );
});
