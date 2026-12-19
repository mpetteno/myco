/*
 * A deep module chains parts that nothing else in the app calls, so a screen gets what it shows
 * from one call and the order of the parts lives in one file. This test names, for each deep
 * module, the functions it chains, and fails when another file under src imports one. Tests may:
 * each part keeps its own unit tests. See docs/architecture.md, "Layers".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;

// For each deep module, the files of its parts and the functions of each that only it calls.
const deepModules = {
  'src/domain/activities/planView.ts': {
    'src/domain/activities/planCards.ts': [
      'calendarItems',
      'groupedPlanItems',
      'sowingCardsByItem',
      'transplantCardsByItem',
      'visibleGroups',
    ],
    'src/domain/activities/plannerSeedbed.ts': ['seedbedProjection'],
    'src/domain/activities/planPositions.ts': ['rowsReadyToSchedule', 'transplantPositionPlans'],
    'src/domain/activities/planReview.ts': ['listedPlan', 'reviewedWork'],
    'src/domain/activities/planRowFactory.ts': ['pairedCut'],
    'src/domain/activities/planTiming.ts': ['planTimings'],
    'src/domain/activities/planTransplants.ts': [
      'outdoorPlantings',
      'seedbedSowings',
      'sowingWindowsOf',
      'timedTransplant',
      'transplantOptionsIn',
      'transplantSupplyPlans',
    ],
    'src/domain/activities/preparationAmendments.ts': ['preparationAmendmentScope'],
  },
};

// `import { a, b as c } from '…'` and `export { a } from '…'`, type-only ones included.
const namedImports = /\b(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

function importedFile(path, specifier) {
  const target = specifier.startsWith('@/')
    ? `src/${specifier.slice(2)}`
    : specifier.startsWith('.')
      ? join(dirname(path), specifier)
      : null;
  return target && (/\.tsx?$/.test(target) ? target : `${target}.ts`);
}

/** Each import of a chained function from a file other than its deep module or its own part. */
export function chainedImports(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
  modules = deepModules,
) {
  return files.flatMap((path) =>
    [...read(path).matchAll(namedImports)].flatMap(([, names, specifier]) => {
      const target = importedFile(path, specifier);
      const owner = Object.keys(modules).find((module) => modules[module][target]);
      if (!owner || path === owner || path === target) return [];
      const imported = names.split(',').map(
        (name) =>
          name
            .trim()
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)[0],
      );
      return imported
        .filter((name) => modules[owner][target].includes(name))
        .map((name) => `${path} imports ${name}, which only ${owner} calls`);
    }),
  );
}

test('the parts a deep module chains are imported by that module alone', () => {
  assert.deepEqual(
    chainedImports(),
    [],
    'Read what is needed from the deep module, or move the call into it: see planView.ts.',
  );
});

test('the check catches alias, relative and renamed imports, and lets the module and other names through', () => {
  const files = {
    'src/domain/a/deep.ts': "import { part } from './parts';",
    'src/domain/a/parts.ts': 'export function part() {}',
    'src/features/x/alias.ts': "import { other, part } from '@/domain/a/parts';",
    'src/domain/a/relative.ts': "import { part as renamed } from './parts';",
    'src/features/x/other.ts': "import { other } from '@/domain/a/parts';",
  };
  const modules = { 'src/domain/a/deep.ts': { 'src/domain/a/parts.ts': ['part'] } };
  assert.deepEqual(
    chainedImports(Object.keys(files), (path) => files[path], modules),
    [
      'src/features/x/alias.ts imports part, which only src/domain/a/deep.ts calls',
      'src/domain/a/relative.ts imports part, which only src/domain/a/deep.ts calls',
    ],
  );
});

test(
  'the check catches namespace, star, dynamic and suffixed imports, and names after a comment',
  { todo: 'red: the check reads every form that reaches a part (Stage 6)' },
  () => {
    const files = {
      'src/domain/a/deep.ts': "import { part } from './parts';",
      'src/domain/a/parts.ts': 'export function part() {}',
      'src/features/x/namespace.ts': "import * as parts from '@/domain/a/parts';",
      'src/features/x/star.ts': "export * from '@/domain/a/parts';",
      'src/features/x/named-star.ts': "export * as parts from '../../domain/a/parts';",
      'src/features/x/dynamic.ts': "const { part } = await import('@/domain/a/parts');",
      'src/features/x/suffixed.ts': "import { part } from '@/domain/a/parts.js';",
      'src/features/x/commented.ts': "import {\n  other, // why\n  /* see */ part,\n} from '@/domain/a/parts';",
    };
    const modules = { 'src/domain/a/deep.ts': { 'src/domain/a/parts.ts': ['part'] } };
    assert.deepEqual(
      chainedImports(Object.keys(files), (path) => files[path], modules),
      ['namespace', 'star', 'named-star', 'dynamic', 'suffixed', 'commented'].map(
        (name) => `src/features/x/${name}.ts imports part, which only src/domain/a/deep.ts calls`,
      ),
    );
  },
);
