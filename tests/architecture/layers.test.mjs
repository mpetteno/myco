/*
 * The source has four layers: app, features, domain, shared. A layer imports
 * only from the layers below it, and domain is plain TypeScript. This test reads
 * every import in src and names the ones that break either rule.
 * See docs/architecture.md, "Layers".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const importPattern = /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;

// What each layer may not import. src/main.tsx is the entry and belongs to no layer.
const forbidden = {
  shared: ['domain', 'features', 'app'],
  domain: ['features', 'app'],
  features: ['app'],
};

// Which feature area imports which, as measured when the areas were formed. The
// list may only shrink. account, canvas, catalogue, gardens, guide, notes and
// records import no other area; the pairs to canvas came with the camera when
// it left the layout editor (move M6).
const areaImports = {
  'actual-state': ['calendar', 'canvas', 'catalogue', 'composters', 'layout-editor', 'notes', 'planning', 'seedbed'],
  advice: ['catalogue', 'planning', 'records'],
  calendar: ['catalogue', 'gardens', 'planning', 'records'],
  composters: ['canvas', 'records'],
  drafts: ['actual-state', 'catalogue', 'layout-editor', 'records', 'seedbed'],
  'garden-workspace': [
    'actual-state',
    'calendar',
    'catalogue',
    'composters',
    'drafts',
    'gardens',
    'layout-editor',
    'notes',
    'planning',
    'records',
    'seedbed',
  ],
  'layout-editor': ['advice', 'canvas', 'catalogue', 'composters', 'gardens'],
  planning: ['advice', 'calendar', 'catalogue', 'records', 'seedbed'],
  seedbed: ['catalogue', 'layout-editor', 'records'],
};

// The areas that still import each other in a circle, because a screen of one
// shows parts of another. The aim is an empty list: see docs/follow-ups.md.
const knot = ['advice', 'calendar', 'layout-editor', 'planning', 'seedbed'];

// How many pairs of the list above lie on a circle: the area imported can reach the one that
// imports it. Each move of docs/follow-ups.md, "Stage 6. Rebuild", brings the number down.
const pairsInCircles = 7;

// The domain layer describes saved data. It runs without a screen or a backend.
const outsideDomain = /^(react|react-dom|react-konva|konva|@supabase)(\/|$)|\/supabase\/client$/;

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

function layerOf(path) {
  const [top, layer, ...rest] = path.split('/');
  return top === 'src' && rest.length > 0 ? layer : null;
}

function importedPath(path, specifier) {
  if (specifier.startsWith('@/')) return `src/${specifier.slice(2)}`;
  if (specifier.startsWith('.')) return join(dirname(path), specifier);
  return null;
}

export function violations(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.flatMap((path) => {
    const banned = forbidden[layerOf(path)] ?? [];
    return [...read(path).matchAll(importPattern)]
      .filter((match) => banned.includes(layerOf(importedPath(path, match[1]) ?? '')))
      .map((match) => `${path} imports ${match[1]}`);
  });
}

const areaOf = (path) => (path.startsWith('src/features/') ? path.split('/')[2] : null);

/** The other areas each feature area imports, both sorted. */
export function areaEdges(
  files = sources(join(root, 'src/features')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  const edges = {};
  for (const path of files)
    for (const match of read(path).matchAll(importPattern)) {
      const to = areaOf(importedPath(path, match[1]) ?? '');
      if (to && to !== areaOf(path)) (edges[areaOf(path)] ??= new Set()).add(to);
    }
  return Object.fromEntries(
    Object.keys(edges)
      .sort()
      .map((area) => [area, [...edges[area]].sort()]),
  );
}

/** The areas that can reach themselves through imports. */
export function areasInCycles(edges) {
  const reaches = (from, to, seen = new Set()) =>
    (edges[from] ?? []).some((next) => next === to || (!seen.has(next) && reaches(next, to, seen.add(next))));
  return Object.keys(edges)
    .filter((area) => reaches(area, area))
    .sort();
}

/** The pairs whose imported area can reach the importing one through imports, as `from > to`. */
export function pairsOnCycle(edges) {
  const reaches = (from, to, seen = new Set()) =>
    from === to || (edges[from] ?? []).some((next) => !seen.has(next) && reaches(next, to, seen.add(next)));
  return Object.entries(edges).flatMap(([from, list]) =>
    list.filter((to) => reaches(to, from)).map((to) => `${from} > ${to}`),
  );
}

export function impurities(
  files = sources(join(root, 'src/domain')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.flatMap((path) => [
    ...(path.endsWith('.tsx') ? [`${path} is a component`] : []),
    ...[...read(path).matchAll(importPattern)]
      .filter((match) => outsideDomain.test(match[1]))
      .map((match) => `${path} imports ${match[1]}`),
  ]);
}

test('no layer imports from a layer above it', () => {
  assert.deepEqual(
    violations(),
    [],
    'Move the shared part down, or pass the upper part in: see WorkspacePanelsScope for an example.',
  );
});

test('the check catches alias, relative, type-only and dynamic imports that point upward', () => {
  const files = {
    'src/shared/ui/Sheet.tsx': "import { Page } from '@/features/x/Page';",
    'src/shared/i18n/en.ts': "import type { Model } from '../../features/x/model';",
    'src/shared/navigation/Menu.tsx': "const App = await import('@/app/App');",
    'src/features/x/Workspace.tsx': "import { WorkspaceShell } from '@/app/shell/WorkspaceShell';",
    'src/domain/layout/bed.ts': "import type { Form } from '@/features/x/Form';",
    'src/shared/units/area.ts': "import { GRID_SIZE_CM } from '@/domain/layout/garden';",
    'src/domain/layout/garden.ts': "import { english } from '@/shared/i18n/i18n';\nimport { bed } from './bed';",
    'src/shared/ui/Button.tsx':
      "import { useI18n } from '@/shared/i18n/I18nProvider';\nimport { x } from './features';",
    'src/features/x/Form.tsx': "import { Button } from '@/shared/ui/Button';\nimport { useState } from 'react';",
    'src/app/App.tsx': "import { Screen } from '@/features/x/Screen';",
    'src/main.tsx': "import { App } from './app/App';",
  };
  assert.deepEqual(
    violations(Object.keys(files), (path) => files[path]),
    [
      'src/shared/ui/Sheet.tsx imports @/features/x/Page',
      'src/shared/i18n/en.ts imports ../../features/x/model',
      'src/shared/navigation/Menu.tsx imports @/app/App',
      'src/features/x/Workspace.tsx imports @/app/shell/WorkspaceShell',
      'src/domain/layout/bed.ts imports @/features/x/Form',
      'src/shared/units/area.ts imports @/domain/layout/garden',
    ],
  );
});

test('the domain layer has no components and imports no React, canvas or backend code', () => {
  assert.deepEqual(impurities(), [], 'Keep screens, hooks and repositories in features.');
});

test('the domain check catches components, React, the canvas and the backend client', () => {
  const files = {
    'src/domain/layout/BedLabel.tsx': "import { Text } from 'react-konva';",
    'src/domain/layout/useBed.ts': "import { useState } from 'react';",
    'src/domain/gardens/gardens.ts': "import { getSupabaseClient } from '@/shared/supabase/client';",
    'src/domain/gardens/session.ts': "import type { User } from '@supabase/supabase-js';",
    'src/domain/layout/bed.ts':
      "import { snapToGridCm } from './garden';\nimport { english } from '@/shared/i18n/i18n';",
  };
  assert.deepEqual(
    impurities(Object.keys(files), (path) => files[path]),
    [
      'src/domain/layout/BedLabel.tsx is a component',
      'src/domain/layout/BedLabel.tsx imports react-konva',
      'src/domain/layout/useBed.ts imports react',
      'src/domain/gardens/gardens.ts imports @/shared/supabase/client',
      'src/domain/gardens/session.ts imports @supabase/supabase-js',
    ],
  );
});

test('feature areas import each other only along the recorded list', () => {
  assert.deepEqual(
    areaEdges(),
    areaImports,
    'A new pair needs a reason before it joins the list. A pair that is gone is deleted from it.',
  );
});

test('no feature area outside the recorded knot is part of an import cycle', () => {
  assert.deepEqual(areasInCycles(areaEdges()), knot, 'When an area leaves the knot, delete it from the list.');
});

test('the record repositories live in records, which imports no other area', () => {
  const edges = areaEdges();
  const importers = Object.keys(edges).filter((area) => edges[area].includes('records'));
  assert.ok(importers.length > 0, 'No area imports from src/features/records.');
  assert.equal(edges.records, undefined, 'records reads and writes the saved garden: it imports no other area.');
  for (const area of ['advice', 'calendar', 'composters', 'layout-editor', 'planning', 'seedbed'])
    assert.ok(!edges[area].includes('actual-state'), `${area} reaches the records through the Actual state screens.`);
});

test('the camera and the garden viewport form an area of their own, which imports no other', () => {
  const edges = areaEdges();
  assert.ok(sources(join(root, 'src/features/canvas')).length > 0, 'The camera lives in src/features/canvas.');
  assert.equal(edges.canvas, undefined, 'The canvas area imports no other area.');
  assert.ok(!edges.composters.includes('layout-editor'), 'A composter is drawn without the layout editor.');
  assert.ok(!areasInCycles(edges).includes('composters'), 'composters leaves the knot.');
});

test('the advice parts take a narrow value and import nothing of the layout editor', () => {
  const edges = areaEdges();
  assert.ok(!edges.advice.includes('layout-editor'), 'Advice takes the bed editor through its own narrow value.');
});

test('the pairs of areas that lie on a circle only get fewer', () => {
  assert.equal(
    pairsOnCycle(areaEdges()).length,
    pairsInCircles,
    'A new pair on a circle needs a reason. When a move removes pairs, lower the number.',
  );
});

test(
  'no feature area is part of an import cycle',
  { todo: 'red: moves M7, M8 and M9 untie the circle (Stage 6)' },
  () => {
    const edges = areaEdges();
    assert.deepEqual(areasInCycles(edges), [], `Pairs on a circle: ${pairsOnCycle(edges).join(', ')}.`);
  },
);

test(
  'the crop fields, the task preview and the planning references live in the area that owns them',
  { todo: 'red: moves M7, M8 and M9 (Stage 6)' },
  () => {
    const edges = areaEdges();
    assert.ok(!edges.seedbed.includes('layout-editor'), 'The crop and variety fields live in the catalogue (move M7).');
    assert.ok(!edges.calendar.includes('planning'), "A task's work preview lives in the calendar (move M8).");
    assert.ok(!edges.planning.includes('advice'), 'The planning references live in planning (move M9).');
  },
);

test('every allowed pair of areas carries its reason', { todo: 'red: a reason beside each pair (Stage 6)' }, () => {
  for (const [area, pairs] of Object.entries(areaImports)) {
    assert.ok(!Array.isArray(pairs), `${area} lists its pairs without their reasons.`);
    for (const [to, reason] of Object.entries(pairs))
      assert.match(reason, /^[A-Z].{10,}\.$/, `${area} imports ${to}: give the reason in a sentence.`);
  }
});

test('the area check reads the area from the path and finds the areas in a cycle', () => {
  const files = {
    'src/features/a/Page.tsx': "import { Panel } from '@/features/b/Panel';\nimport { Row } from './Row';",
    'src/features/b/Panel.tsx': "import type { Item } from '@/features/c/sub/item';",
    'src/features/c/sub/item.ts': "import { load } from '@/features/b/bRepository';\nimport { x } from '@/domain/x/x';",
    'src/features/d/Leaf.tsx': "import { Button } from '@/shared/ui/Button';\nimport { c } from '@/features/c/c';",
  };
  const edges = areaEdges(Object.keys(files), (path) => files[path]);
  assert.deepEqual(edges, { a: ['b'], b: ['c'], c: ['b'], d: ['c'] });
  assert.deepEqual(areasInCycles(edges), ['b', 'c']);
  assert.deepEqual(pairsOnCycle(edges), ['b > c', 'c > b']);
});
