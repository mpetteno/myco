/*
 * Loaded data follows one policy, set in src/app/queryClient.ts by the first word of a
 * query's key. So every key starts with `garden` or `catalogue` and is made in a feature's
 * api/queries.ts, and no other file says how long data is trusted, when it is read again or
 * whether a failed read is retried: a retry written beside a query would also outlive the
 * tests' "retries off". See docs/architecture.md, "Loaded data".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSource, readSource, sourceFiles, walk } from '../support/source-tree.mjs';

const policyFile = 'src/app/queryClient.ts';

// The shape of a query: its `queryKey` is a type there, not a key.
const queryType = 'src/shared/types/query.ts';
const usesQueries = /from '@tanstack\/react-query'/;

// A setting of the policy, as an option of a query or a save.
const policyOption = /^(?:staleTime|gcTime|retry|retryDelay|refetchOn\w+|refetchInterval\w*|networkMode)$/;

// The library's own switches for focus, timing and the network, and the store itself.
const policySwitches = ['focusManager', 'notifyManager', 'onlineManager', 'QueryClient'];

const isQueriesFile = (path) => /^src\/features\/.+\/api\/queries\.ts$/.test(path);

// A key as it is declared: `export const recordsKey = (gardenId) => ['garden', …]`, or without
// `export` when only its own file reads under it.
const keyDeclaration = /\b(?:export )?const (\w+Key)\b[^=]*=\s*(?:\([^)]*\)\s*=>\s*)?\[\s*(?:'([^']*)')?/g;

// A key as it is used: `queryKey: recordsKey(gardenId)`, or written on the spot.
const keyUse = /\bqueryKey:\s*(\[\s*(?:'([^']*)')?|\w+)/g;

const scopes = ['garden', 'catalogue'];

// The policy words in `text`: an option of that name in the arguments of any call (a query, a
// save, a set of options), and a use of one of the library's switches. An object that is not
// an argument, such as what a hook returns, may name a field `retry`.
function policyWords(path, text) {
  const words = [];
  walk(parseSource(path, text), (node, parent) => {
    if (node.type === 'CallExpression')
      for (const argument of node.arguments)
        walk(argument, (inner) => {
          if (inner.type === 'Property' && policyOption.test(inner.key.name ?? '')) words.push(inner.key.name);
        });
    const constructed = parent?.type === 'NewExpression' && parent.callee === node;
    const used = parent?.type === 'MemberExpression' && parent.object === node;
    if (node.type === 'Identifier' && policySwitches.includes(node.name) && (constructed || used))
      words.push(node.name);
  });
  return [...new Set(words)];
}

/** The files outside the query set-up that set a part of the reload policy, as `path: word`. */
export function policyOutsideSetUp(files = sourceFiles(), read = readSource) {
  return files
    .filter((path) => path !== policyFile && usesQueries.test(read(path)))
    .flatMap((path) => policyWords(path, read(path)).map((word) => `${path}: ${word}`));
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
  for (const path of files.filter((file) => file !== queryType)) {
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

test(
  'the checks catch a policy on a query written as a plain object, and a key handed to marks or to the store',
  { todo: 'red: a plain query object and a handed key pass unseen (Stage 5)' },
  () => {
    const files = {
      // A query as the app writes them, in a file that does not import the library.
      'src/features/notes/api/queries.ts': [
        "export const notesKey = (gardenId: string) => ['garden', gardenId, 'notes'] as const;",
        'export const notesQuery = (id: string) => ({ queryKey: notesKey(id), queryFn: loadNotes, retry: 5 });',
      ].join('\n'),
      'src/features/notes/hooks/useNotes.ts': [
        'export function useNotes(id: string) {',
        '  const options = { ...notesQuery(id), gcTime: 0 };',
        '  const loose = { refetchOnMount: false };',
        "  const save = useSave({ save, marks: () => [notesKey(id), ['garden', id, 'record'], plantsKey] });",
        '  client.getQueryData(otherKey);',
        "  client.setQueryData(['garden', id, 'notes'], []);",
        // What the hook hands out is not a query: its `retry` is a button's.
        '  return { retry: () => void refetch(), options, loose, save };',
        '}',
      ].join('\n'),
    };
    const read = (path) => files[path];
    const paths = Object.keys(files).sort();
    assert.deepEqual(policyOutsideSetUp(paths, read), [
      'src/features/notes/api/queries.ts: retry',
      'src/features/notes/hooks/useNotes.ts: gcTime',
      'src/features/notes/hooks/useNotes.ts: refetchOnMount',
    ]);
    assert.deepEqual(strayKeys(paths, read), [
      'src/features/notes/hooks/useNotes.ts: a key is written outside an api/queries.ts',
      'src/features/notes/hooks/useNotes.ts: a key is written outside an api/queries.ts',
      'src/features/notes/hooks/useNotes.ts: otherKey is not a key an api/queries.ts declares',
      'src/features/notes/hooks/useNotes.ts: plantsKey is not a key an api/queries.ts declares',
    ]);
  },
);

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
      "const ownKey = ['garden', 'own'] as const;",
      'export const own = queryOptions({ queryKey: ownKey, queryFn });',
      'export const records = (id: string) => queryOptions({ queryKey: recordsKey(id), queryFn, staleTime: 0 });',
      "export const notes = (id: string) => queryOptions({ queryKey: ['notes', id], queryFn });",
      "export const tasks = (id: string) => queryOptions({ queryKey: ['garden', id, 'tasks'], queryFn });",
    ].join('\n'),
    'src/features/advice/hooks/useAdvice.ts': [
      "import { focusManager, useQuery } from '@tanstack/react-query';",
      "import type { QueryClient } from '@tanstack/react-query';",
      'export function useAdvice(client: QueryClient) {',
      '  const { refetch } = useQuery({ ...records(id), enabled: shown, retry: 2, refetchOnWindowFocus: false });',
      "  useQuery({ queryKey: ['garden', id, 'advice'], queryFn });",
      '  client.invalidateQueries({ queryKey: recordsKey(id) });',
      '  client.invalidateQueries({ queryKey: adviceKey });',
      '  focusManager.setFocused(true);',
      // What the hook hands out is not an option of a query.
      '  return { retry: () => void refetch() };',
      '}',
    ].join('\n'),
    // A key of the right kind in the wrong place: its use is refused.
    'src/features/advice/utils/keys.ts': "export const adviceKey = ['garden', 'advice'] as const;",
    // Not a query file: its `retry` is a button's.
    'src/features/gardens/components/GardenList.tsx': 'const actions = { retry: reload };',
  };
  const read = (path) => files[path];
  const paths = Object.keys(files).sort();

  assert.deepEqual(policyOutsideSetUp(paths, read), [
    'src/features/advice/hooks/useAdvice.ts: retry',
    'src/features/advice/hooks/useAdvice.ts: refetchOnWindowFocus',
    'src/features/advice/hooks/useAdvice.ts: focusManager',
    'src/features/records/api/queries.ts: staleTime',
  ]);
  const made = { 'src/app/Other.tsx': "import { QueryClient } from '@tanstack/react-query';\nnew QueryClient();" };
  assert.deepEqual(
    policyOutsideSetUp(Object.keys(made), (path) => made[path]),
    ['src/app/Other.tsx: QueryClient'],
  );
  assert.deepEqual(strayKeys(paths, read), [
    'src/features/advice/hooks/useAdvice.ts: a key is written outside an api/queries.ts',
    'src/features/advice/hooks/useAdvice.ts: adviceKey is not a key an api/queries.ts declares',
    "src/features/records/api/queries.ts: a key does not start with 'garden' or 'catalogue'",
    "src/features/records/api/queries.ts: draftsKey does not start with 'garden' or 'catalogue'",
  ]);
});
