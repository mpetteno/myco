/*
 * A feature area keeps its files in folders named for what they hold, as in Bulletproof
 * React: api (repositories, the tables of words for their failures, and queries.ts, the keys
 * and queries of the area's loaded data),
 * components, hooks (and contexts that exist to provide one), types (type-only files) and
 * utils (other plain TypeScript). An area has only the folders it needs. Inside components
 * a large area may group its files one level deeper by topic. See docs/code-style.md.
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const kinds = ['api', 'components', 'hooks', 'types', 'utils'];

function featureFiles(directory = join(root, 'src/features')) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? featureFiles(path) : [relative(root, path)];
  });
}

// Why a file of `kind` named `name` with `text` does not belong there, or nothing when it does.
function misfit(kind, name, text) {
  const hook = /^use[A-Z]\w*\.ts$/.test(name);
  const backend = /(?:Repository|Errors)\.ts$/.test(name);
  if (backend) return kind === 'api' ? undefined : 'a repository or error translator belongs in api';
  if (name === 'queries.ts') return kind === 'api' ? undefined : 'the queries of an area belong in api';
  if (hook) return kind === 'hooks' ? undefined : 'a hook belongs in hooks';
  switch (kind) {
    case 'api':
      return 'api holds repositories, error translators and queries.ts';
    case 'components':
      return name.endsWith('.tsx') ? undefined : 'components holds .tsx files';
    case 'hooks':
      return /createContext|^export (?:async )?function use[A-Z]/m.test(text)
        ? undefined
        : 'hooks holds hooks and the contexts that provide them';
    case 'types':
      return /^export (?!type\b)/m.test(text) ? 'types holds files that export only types' : undefined;
    case 'utils':
      return name.endsWith('.ts') ? undefined : 'utils holds plain TypeScript';
  }
}

/** Feature files outside the folder of their kind, as `path: reason`. */
export function misplacedFeatureFiles(files = featureFiles(), read = (path) => readFileSync(join(root, path), 'utf8')) {
  return files.flatMap((path) => {
    const parts = path.split('/').slice(2);
    const at = parts.findIndex((part) => kinds.includes(part));
    if (at < 1) return [`${path}: not in a type folder (${kinds.join(', ')})`];
    const depth = parts.length - at - 2;
    if (depth > (parts[at] === 'components' ? 1 : 0)) return [`${path}: too deep inside ${parts[at]}`];
    const reason = misfit(parts[at], parts.at(-1), read(path));
    return reason ? [`${path}: ${reason}`] : [];
  });
}

test('each feature file sits in the folder of its kind', () => {
  assert.deepEqual(misplacedFeatureFiles(), []);
});

test('the check finds files outside a type folder or in the wrong one', () => {
  const files = {
    'src/features/a/Page.tsx': 'export function Page() {}',
    'src/features/a/components/Panel.tsx': 'export function Panel() {}',
    'src/features/a/components/cards/Card.tsx': 'export function Card() {}',
    'src/features/a/components/cards/deep/Card.tsx': 'export function Card() {}',
    'src/features/a/components/aRepository.ts': 'export async function load() {}',
    'src/features/a/hooks/useThing.ts': 'export function useThing() {}',
    'src/features/a/hooks/helper.ts': 'export const x = 1;',
    'src/features/a/types/aTypes.ts': 'export type A = string;\nexport const B = 1;',
    'src/features/a/utils/useLater.ts': 'export function useLater() {}',
    'src/features/b/sub/api/subRepository.ts': 'export async function load() {}',
  };
  assert.deepEqual(
    misplacedFeatureFiles(Object.keys(files), (path) => files[path]),
    [
      'src/features/a/Page.tsx: not in a type folder (api, components, hooks, types, utils)',
      'src/features/a/components/cards/deep/Card.tsx: too deep inside components',
      'src/features/a/components/aRepository.ts: a repository or error translator belongs in api',
      'src/features/a/hooks/helper.ts: hooks holds hooks and the contexts that provide them',
      'src/features/a/types/aTypes.ts: types holds files that export only types',
      'src/features/a/utils/useLater.ts: a hook belongs in hooks',
    ],
  );
});

test('the queries of an area sit in its api folder, in queries.ts', () => {
  const files = {
    'src/features/a/api/queries.ts': 'export const aKey = [];',
    'src/features/a/api/aQueries.ts': 'export const aKey = [];',
    'src/features/a/hooks/queries.ts': 'export const aKey = [];',
    'src/features/a/utils/queries.ts': 'export const aKey = [];',
  };
  assert.deepEqual(
    misplacedFeatureFiles(Object.keys(files), (path) => files[path]),
    [
      'src/features/a/api/aQueries.ts: api holds repositories, error translators and queries.ts',
      'src/features/a/hooks/queries.ts: the queries of an area belong in api',
      'src/features/a/utils/queries.ts: the queries of an area belong in api',
    ],
  );
});
