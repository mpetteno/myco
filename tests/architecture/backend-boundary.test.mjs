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
test(
  "the app's client and the tests' client switch the library's own read retries off",
  { todo: 'red: read retries off (Stage 5)' },
  () => {
    for (const path of ['src/shared/supabase/client.ts', 'tests/support/supabase-client.mjs'])
      assert.match(readFileSync(join(root, path), 'utf8'), /db:\s*\{\s*retry:\s*false\s*\}/, path);
  },
);
