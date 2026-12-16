/*
 * Loaded data follows one policy, set in src/app/queryClient.ts by the first word of a
 * query's key. So every key starts with `garden` or `catalogue` and is made in a feature's
 * api/queries.ts, and no other file says how long data is trusted, when it is read again or
 * whether a failed read is retried: a retry written beside a query would also outlive the
 * tests' "retries off". See docs/architecture.md, "Loaded data".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

const policyFile = 'src/app/queryClient.ts';
const usesQueries = /from '@tanstack\/react-query'/;

// A setting of the policy, or one of the library's own switches for focus, timing and the network.
const policyWord =
  /\b(?:staleTime|gcTime|retry|retryDelay|refetchOn\w+|refetchInterval\w*|networkMode)\s*:|\b(?:focusManager|notifyManager|onlineManager)\b|\bnew QueryClient\b/g;

const isQueriesFile = (path) => /^src\/features\/.+\/api\/queries\.ts$/.test(path);

// A key as it is declared: `export const recordsKey = (gardenId) => ['garden', …]`.
const keyDeclaration = /\bexport const (\w+Key)\b[^=]*=\s*(?:\([^)]*\)\s*=>\s*)?\[\s*(?:'([^']*)')?/g;

// A key as it is used: `queryKey: recordsKey(gardenId)`, or written on the spot.
const keyUse = /\bqueryKey:\s*(\[\s*(?:'([^']*)')?|\w+)/g;

const scopes = ['garden', 'catalogue'];

/** The files outside the query set-up that set a part of the reload policy, as `path: word`. */
export function policyOutsideSetUp(files = sourceFiles(), read = readSource) {
  return files
    .filter((path) => path !== policyFile && usesQueries.test(read(path)))
    .flatMap((path) =>
      [...read(path).matchAll(policyWord)].map((match) => `${path}: ${match[0].replace(/\s*:$/, '')}`),
    );
}

/** The keys that do not start with `garden` or `catalogue`, or that are not one a queries.ts declares. */
export function strayKeys(files = sourceFiles(), read = readSource) {
  const declared = new Set();
  const problems = [];
  for (const path of files.filter(isQueriesFile)) {
    for (const [, name, scope] of read(path).matchAll(keyDeclaration)) {
      if (scopes.includes(scope)) declared.add(name);
      else problems.push(`${path}: ${name} does not start with 'garden' or 'catalogue'`);
    }
  }
  for (const path of files) {
    for (const [, written, scope] of read(path).matchAll(keyUse)) {
      if (written.startsWith('[')) {
        if (!isQueriesFile(path)) problems.push(`${path}: a key is written outside an api/queries.ts`);
        else if (!scopes.includes(scope)) problems.push(`${path}: a key does not start with 'garden' or 'catalogue'`);
      } else if (!declared.has(written)) problems.push(`${path}: ${written} is not a key an api/queries.ts declares`);
    }
  }
  return problems.sort();
}

test('only the query set-up says how long data is trusted, when it is read again and what is retried', () => {
  assert.deepEqual(policyOutsideSetUp(), []);
});

test('every query key starts with garden or catalogue and comes from an api/queries.ts', () => {
  assert.deepEqual(strayKeys(), []);
});

test('the checks catch a policy set beside a query and a key of another kind or place', () => {
  const files = {
    'src/app/queryClient.ts': "import { QueryClient } from '@tanstack/react-query';\nnew QueryClient({ retry: 1 });",
    'src/features/records/api/queries.ts': [
      "import { queryOptions } from '@tanstack/react-query';",
      "export const recordsKey = (gardenId: string) => ['garden', gardenId, 'records'] as const;",
      "export const draftsKey = (gardenId: string) => ['drafts', gardenId] as const;",
      'export const records = (id: string) => queryOptions({ queryKey: recordsKey(id), queryFn, staleTime: 0 });',
      "export const notes = (id: string) => queryOptions({ queryKey: ['notes', id], queryFn });",
      "export const tasks = (id: string) => queryOptions({ queryKey: ['garden', id, 'tasks'], queryFn });",
    ].join('\n'),
    'src/features/advice/hooks/useAdvice.ts': [
      "import { focusManager, useQuery } from '@tanstack/react-query';",
      'useQuery({ ...records(id), enabled: shown, retry: 2, refetchOnWindowFocus: false });',
      "useQuery({ queryKey: ['garden', id, 'advice'], queryFn });",
      'client.invalidateQueries({ queryKey: recordsKey(id) });',
      'client.invalidateQueries({ queryKey: adviceKey });',
    ].join('\n'),
    // A key of the right kind in the wrong place: its use is refused.
    'src/features/advice/utils/keys.ts': "export const adviceKey = ['garden', 'advice'] as const;",
    // Not a query file: its `retry` is a button's.
    'src/features/gardens/components/GardenList.tsx': 'const actions = { retry: reload };',
  };
  const read = (path) => files[path];
  const paths = Object.keys(files).sort();

  assert.deepEqual(policyOutsideSetUp(paths, read), [
    'src/features/advice/hooks/useAdvice.ts: focusManager',
    'src/features/advice/hooks/useAdvice.ts: retry',
    'src/features/advice/hooks/useAdvice.ts: refetchOnWindowFocus',
    'src/features/records/api/queries.ts: staleTime',
  ]);
  assert.deepEqual(strayKeys(paths, read), [
    'src/features/advice/hooks/useAdvice.ts: a key is written outside an api/queries.ts',
    'src/features/advice/hooks/useAdvice.ts: adviceKey is not a key an api/queries.ts declares',
    "src/features/records/api/queries.ts: a key does not start with 'garden' or 'catalogue'",
    "src/features/records/api/queries.ts: draftsKey does not start with 'garden' or 'catalogue'",
  ]);
});
