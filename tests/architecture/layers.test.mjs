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

// Which feature area imports which, each pair with its reason. The list may only shrink: a new
// pair fails the test until it is written here with its reason, and a pair that is gone until it
// is deleted. account, canvas, catalogue, gardens, guide, notes and records import no other area;
// the areas form layers, as docs/architecture.md, "Layers", lists them.
const areaImports = {
  'actual-state': {
    calendar:
      "Its calendar and harvest views draw the month grid and the harvest agenda, and an activity's work preview.",
    canvas: 'Its garden and bed drawings move with the camera.',
    catalogue: "It names crops in the person's language.",
    composters: "It shows a composter's details, fill and form, and the work recorded on it.",
    'layout-editor': "It draws the garden and a bed's areas, with the garden's settings, recap and summary.",
    notes: "Its composter and seedbed screens draw the phone's note actions.",
    planning: "It records work with the planner's work fields, transplant positions and green manure advice.",
    seedbed: "It shows, records and completes the seedbed's sowings.",
  },
  advice: {
    catalogue: 'Advice reads the crops, their references and their names.',
    planning:
      "Upcoming work shows an activity's window and readiness, and reads the planning references, as the planner does.",
    records: "Advice reads the garden's records and activities.",
  },
  calendar: {
    catalogue:
      "It names the crops, reads them with their references for the harvest windows, and shows a crop's growing calendar.",
    gardens: 'The work calendar for several gardens reads them.',
    records: 'It reads the records it shows.',
  },
  composters: {
    canvas: "A composter is drawn with the garden's camera.",
    records: "A change to the composters is saved as the garden's record of the day.",
  },
  drafts: {
    'actual-state': "A draft's history shows a plant's outcome as Actual state does.",
    catalogue: "It names crops in the person's language.",
    'layout-editor':
      "The draft history panel answers the garden editor's history button and scopes a bed's areas as the bed editor does.",
    records: "Drafts read the garden's records.",
    seedbed: "A draft's history shows a seedbed event.",
  },
  'garden-workspace': {
    'actual-state': 'The workspace shows Actual state, its timeline and its details.',
    calendar: "It opens the full calendar and previews an activity's work on a phone.",
    catalogue: "It names crops in the person's language.",
    composters: "It saves the composters as the day's record and words the activity that records the change.",
    drafts: 'It shows the draft picker, its actions, its page and its history.',
    gardens: 'The full calendar opens an entry of another garden by reading that garden.',
    'layout-editor': 'It shows the garden editor, its recap and its settings.',
    notes: "It shows the garden's notes.",
    planning: "It shows the planner and an activity's green manure advice.",
    records: 'It reads and saves drafts, records and activities.',
    seedbed: "It reads the seedbed's events, saves a loss or a discard, and previews a sowing plan on a phone.",
  },
  'layout-editor': {
    advice: "The editors show the garden's and a bed's advice.",
    canvas: 'Its drawings move with the camera.',
    catalogue: 'It picks crops from the catalogue and names them.',
    composters: 'The garden editor draws, places and edits composters.',
    gardens: "It saves through the garden's save queue and shows the garden's own forms and dialogs.",
  },
  planning: {
    calendar: "The planner's calendar draws the month grid.",
    catalogue: "It names crops in the person's language and reads the crops' references and the products.",
    records: 'It reads and saves drafts and activities.',
    seedbed: 'It opens the seedbed and previews its plan from a sowing.',
  },
  seedbed: {
    catalogue: 'It picks crops from the catalogue and names them.',
    records: "It reads and saves the seedbed's activities and timeline.",
  },
};

// The domain layer describes saved data. It runs without a screen or a backend.
const outsideDomain = /^(react|react-dom|react-konva|konva|@supabase)(\/|$)|\/supabase\/client$/;

// A read of the clock: the time now (`new Date()`, `Date()`, `Date.now` called or passed on,
// `performance.now`), or today's day.
const clockRead = /(?<![\w.$])Date\(\s*\)|\bDate\.now\b|\bperformance\.now\b|\blocalDay\(\s*\)/;

// The code of a file without its comments, which may name what the code does not do.
const withoutComments = (source) => source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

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

/** The domain files that read the clock. */
export function clockReads(
  files = sources(join(root, 'src/domain')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.filter((path) => clockRead.test(withoutComments(read(path))));
}

/**
 * The domain files that compare values as JSON text: a `JSON.stringify` call with `===` or `!==`
 * right before it or right after its closing parenthesis, on one line or across lines. Two texts
 * held in variables and compared later are not seen.
 */
export function textCompares(
  files = sources(join(root, 'src/domain')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.filter((path) => comparesJsonText(withoutComments(read(path))));
}

// Whether `code` has a `JSON.stringify` call compared directly, on either side of it.
function comparesJsonText(code) {
  for (const match of code.matchAll(/\bJSON\.stringify\(/g)) {
    if (/[!=]==\s*$/.test(code.slice(0, match.index))) return true;
    let depth = 0;
    let at = match.index + match[0].length - 1;
    for (; at < code.length; at++) {
      if (code[at] === '(') depth++;
      else if (code[at] === ')' && --depth === 0) break;
    }
    if (/^\s*[!=]==/.test(code.slice(at + 1))) return true;
  }
  return false;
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

test('the domain reads no clock: the day or the time comes from its caller', () => {
  assert.deepEqual(
    clockReads(),
    [],
    'Take the day as a parameter; a hook reads it with useToday. See docs/code-style.md.',
  );
});

test('the clock check catches the time now and today, not a date that is given or a comment', () => {
  const files = {
    'src/domain/a.ts': 'const at = new Date();',
    'src/domain/b.ts': 'const stamp = Date.now();',
    'src/domain/c.ts': 'export function f(today = localDay()) {}',
    'src/domain/d.ts': 'const day = localDay(new Date(at)); const parsed = new Date(text);',
    'src/domain/e.ts': 'export function f(now: () => number = Date.now) {}',
    'src/domain/f.ts': 'const started = performance.now();',
    'src/domain/g.ts': 'const text = Date();',
    'src/domain/h.ts': '// The caller gives the day rather than reading localDay() here.\n/* not new Date() */',
  };
  assert.deepEqual(
    clockReads(Object.keys(files), (path) => files[path]),
    ['src/domain/a.ts', 'src/domain/b.ts', 'src/domain/c.ts', 'src/domain/e.ts', 'src/domain/f.ts', 'src/domain/g.ts'],
  );
});

test('the domain compares data by what it holds, not as JSON text', () => {
  assert.deepEqual(textCompares(), [], 'Compare with sameData (src/shared/types/sameData.ts).');
});

test('the text check catches a JSON text compared on one line or across lines, not JSON written for a key', () => {
  const files = {
    'src/domain/a.ts': 'const same = JSON.stringify(a) === JSON.stringify(b);',
    'src/domain/b.ts': 'const edited =\n  JSON.stringify(saved(a)) !==\n  JSON.stringify(saved(b));',
    'src/domain/c.ts': 'const same = before === JSON.stringify(after);',
    'src/domain/d.ts': 'const key = JSON.stringify([bed, area]);\nconst found = keys.has(key) === true;',
    'src/domain/e.ts': 'return {\n  key: JSON.stringify([a, b]),\n  changed: count(a) !== count(b),\n};',
    'src/domain/f.ts': 'const found = keys.has(JSON.stringify([bed, area])) && size(rows) !== 0;',
    'src/domain/g.ts': 'const gone = windows.get(JSON.stringify([crop, day])) === undefined;',
    'src/domain/h.ts': '// Not JSON.stringify(a) === JSON.stringify(b): fields may come in another order.',
  };
  assert.deepEqual(
    textCompares(Object.keys(files), (path) => files[path]),
    ['src/domain/a.ts', 'src/domain/b.ts', 'src/domain/c.ts'],
  );
});

test('feature areas import each other only along the recorded list', () => {
  assert.deepEqual(
    areaEdges(),
    Object.fromEntries(Object.entries(areaImports).map(([area, pairs]) => [area, Object.keys(pairs).sort()])),
    'A new pair needs a reason before it joins the list. A pair that is gone is deleted from it.',
  );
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
});

test('the advice parts take a narrow value and import nothing of the layout editor', () => {
  const edges = areaEdges();
  assert.ok(!edges.advice.includes('layout-editor'), 'Advice takes the bed editor through its own narrow value.');
});

test('no feature area is part of an import cycle', () => {
  const edges = areaEdges();
  assert.deepEqual(areasInCycles(edges), [], `Pairs on a circle: ${pairsOnCycle(edges).join(', ')}.`);
});

test('the seedbed, the calendar and the planner no longer import the areas moves M7 to M9 took them off', () => {
  const edges = areaEdges();
  assert.ok(
    !edges.seedbed.includes('layout-editor'),
    'The seedbed takes the crop fields from the catalogue (move M7).',
  );
  assert.ok(
    !edges.calendar.includes('planning'),
    "The calendar draws an activity's work preview of its own (move M8).",
  );
  assert.ok(!edges.planning.includes('advice'), 'The planner reads its references with a hook of its own (move M9).');
});

test('every allowed pair of areas carries its reason', () => {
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
