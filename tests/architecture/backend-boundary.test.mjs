/*
 * Keeps Supabase confined: only repository modules (*Repository.ts) and
 * src/shared/supabase/ may import the provider SDK or the client. Everything
 * else uses Myco's own types, so a provider change rewrites those files only.
 * See docs/architecture.md, "Backend boundary".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const backendImport = /(?:from\s+|import\s*\(\s*)['"]([^'"]*(?:@supabase\/[^'"]*|\/supabase\/client))['"]/g;
const allowed = (path) => path.endsWith('Repository.ts') || path.startsWith('src/shared/supabase/');

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

export function violations(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files
    .filter((path) => !allowed(path))
    .flatMap((path) => [...read(path).matchAll(backendImport)].map((match) => `${path} imports ${match[1]}`));
}

test('only repositories and src/shared/supabase import Supabase', () => {
  assert.deepEqual(violations(), [], 'Move these calls into a *Repository.ts file and use Myco types elsewhere.');
});

test(
  'the check catches the database helpers outside the boundary, and leaves the error codes alone',
  { todo: 'red: the boundary lets the database helpers through (Stage 5)' },
  () => {
    const files = {
      'src/features/x/hooks/useName.ts': "import { call } from '@/shared/supabase/database';",
      'src/features/x/utils/list.ts': "import { readAll } from '@/shared/supabase/paging';",
      'src/features/x/api/xRepository.ts': "import { call, saveRow } from '@/shared/supabase/database';",
      'src/features/x/api/xErrors.ts': "import { errorCodes } from '@/shared/supabase/errorCodes';",
    };
    assert.deepEqual(
      violations(Object.keys(files), (path) => files[path]),
      [
        'src/features/x/hooks/useName.ts imports @/shared/supabase/database',
        'src/features/x/utils/list.ts imports @/shared/supabase/paging',
      ],
    );
  },
);

test('the check catches static, type-only and dynamic imports outside the boundary', () => {
  const files = {
    'src/features/x/Panel.tsx': "import type { User } from '@supabase/supabase-js';",
    'src/features/x/model.ts': "import { getSupabaseClient } from '../../shared/supabase/client';",
    'src/features/x/Page.tsx': "type U = import('@supabase/supabase-js').User;",
    'src/features/x/xRepository.ts': "import { getSupabaseClient } from '../../shared/supabase/client';",
    'src/shared/supabase/client.ts': "import { createClient } from '@supabase/supabase-js';",
    'src/features/x/clean.ts': "import { listGardens } from '../gardens/gardenRepository';",
  };
  assert.deepEqual(
    violations(Object.keys(files), (path) => files[path]),
    [
      'src/features/x/Panel.tsx imports @supabase/supabase-js',
      'src/features/x/model.ts imports ../../shared/supabase/client',
      'src/features/x/Page.tsx imports @supabase/supabase-js',
    ],
  );
});

// By the owner's choice a read is asked once: the app decides about a second try, not the library.
test("the app's client and the tests' client switch the library's own read retries off", () => {
  for (const path of ['src/shared/supabase/client.ts', 'tests/support/supabase-client.mjs'])
    assert.match(readFileSync(join(root, path), 'utf8'), /db:\s*\{\s*retry:\s*false\s*\}/, path);
});

// The repositories that still read the client's `error` themselves, or throw an error that is
// not the app's. None is left, and none is added.
const ownFailureHandling = [];

// The code of a file without its comments and import statements.
const codeOf = (source) => source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').replace(/^import\b[^;]*;/gm, '');

/**
 * Repositories that handle a failure themselves. A repository asks through the helpers of
 * src/shared/supabase (dataOf, readOne, readAll…, saveRow, call), which throw the app's error:
 * it never names an answer's `error`, and never throws a plain Error or a bare object.
 */
export function ownFailures(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  const handled = /\berror\b|\b[a-z]\w*Error\b(?!\()|throw new \w*Error\(|throw \{/;
  return files.filter((path) => path.endsWith('Repository.ts')).filter((path) => handled.test(codeOf(read(path))));
}

test("a repository asks through the shared helpers, which throw the app's error", () => {
  assert.deepEqual(
    ownFailures(),
    ownFailureHandling,
    'Ask through dataOf, resultOf, readOne, readAll, saveRow or call.',
  );
});

test('the check catches an error read off an answer, a plain Error and a bare object', () => {
  const files = {
    'src/features/x/api/readRepository.ts': 'const { data, error } = await query;\nif (error) throw mapped(error);',
    'src/features/x/api/sessionRepository.ts': 'const { error: sessionError } = await auth.getSession();',
    'src/features/x/api/plainRepository.ts': "if (!data) throw new Error('No data');",
    'src/features/x/api/objectRepository.ts': "throw { code: 'photo-upload' };",
    'src/features/x/api/cleanRepository.ts':
      "import { dataError } from '@/shared/errors/dataError';\n// No error is read here.\nconst row = await readOne(query, texts);\nthrow dataError('x.gone');",
    'src/features/x/utils/other.ts': 'if (error) throw error;',
  };
  assert.deepEqual(
    ownFailures(Object.keys(files), (path) => files[path]),
    [
      'src/features/x/api/readRepository.ts',
      'src/features/x/api/sessionRepository.ts',
      'src/features/x/api/plainRepository.ts',
      'src/features/x/api/objectRepository.ts',
    ],
  );
});
