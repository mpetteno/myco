// The source is layered: app, then features, then shared. A layer imports only
// from the layers below it. This test reads every import in src and names the
// ones that point upward. See docs/architecture.md, "Layers".

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const importPattern = /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;
// What each layer may not import. src/main.tsx is the entry and belongs to no layer.
const forbidden = {
  shared: ['features', 'app'],
  features: ['app'],
};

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
    ],
  );
});
