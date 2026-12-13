// The source has four layers: app, features, domain, shared. A layer imports
// only from the layers below it, and domain is plain TypeScript. This test reads
// every import in src and names the ones that break either rule.
// See docs/architecture.md, "Layers".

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
    'src/shared/ui/Sheet.tsx': "import { GuidePage } from '@/features/guide/GuidePage';",
    'src/shared/i18n/en.ts': "import type { Bed } from '../../features/beds/bed';",
    'src/shared/navigation/Menu.tsx': "const App = await import('@/app/App');",
    'src/features/gardens/Workspace.tsx': "import { WorkspaceShell } from '@/app/shell/WorkspaceShell';",
    'src/domain/layout/bed.ts': "import type { BedForm } from '@/features/beds/BedForm';",
    'src/shared/units/area.ts': "import { GRID_SIZE_CM } from '@/domain/layout/garden';",
    'src/domain/layout/garden.ts': "import { english } from '@/shared/i18n/i18n';\nimport { bed } from './bed';",
    'src/shared/ui/Button.tsx':
      "import { useI18n } from '@/shared/i18n/I18nProvider';\nimport { x } from './features';",
    'src/features/beds/BedForm.tsx': "import { Button } from '@/shared/ui/Button';\nimport { useState } from 'react';",
    'src/app/App.tsx': "import { AuthScreen } from '@/features/auth/AuthScreen';",
    'src/main.tsx': "import { App } from './app/App';",
  };
  assert.deepEqual(
    violations(Object.keys(files), (path) => files[path]),
    [
      'src/shared/ui/Sheet.tsx imports @/features/guide/GuidePage',
      'src/shared/i18n/en.ts imports ../../features/beds/bed',
      'src/shared/navigation/Menu.tsx imports @/app/App',
      'src/features/gardens/Workspace.tsx imports @/app/shell/WorkspaceShell',
      'src/domain/layout/bed.ts imports @/features/beds/BedForm',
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
