/*
 * Data the database owns is read through a query hook of its feature, so a component file
 * imports no repository, and nothing reloads data by listening for the window's focus: the
 * query set-up (src/app/queryClient.ts) owns that policy and is the one file that listens for
 * it. The list of component files holds what breaks the rule today and may only shrink. One
 * more file listens for focus, to learn that the day changed: the app's one clock, `useToday`.
 * See docs/code-style.md, "State", and docs/follow-ups.md, "Stage 6. Rebuild".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

const importPattern = /(?:\bfrom\s+|\bimport\s+|\bimport\s*\(\s*)['"]([^'"]+)['"]/g;

// A file of an `api` folder, or a repository wherever it lives. A type counts: it ties the screen to the rows.
const dataModule = /(?:\/api\/[^/]+|Repository)$/;

const focusListener = /addEventListener\(\s*['"](?:focus|visibilitychange)['"]/;

/** The component files that import from a data module, sorted. */
export function repositoryImports(files = sourceFiles(), read = readSource) {
  return files.filter(
    (path) =>
      path.endsWith('.tsx') && [...read(path).matchAll(importPattern)].some((match) => dataModule.test(match[1])),
  );
}

/** The files that listen for the window regaining focus or the page being shown again, sorted. */
export function focusListeners(files = sourceFiles(), read = readSource) {
  return files.filter((path) => focusListener.test(read(path)));
}

// Component files that still import a repository, an error table or a type of one. A file
// that reads through a query hook leaves the list. Stage 6 empties it.
const componentsThatImportData = [
  'src/features/account/components/AuthServiceProvider.tsx',
  'src/features/actual-state/components/SeedbedRecordPreview.tsx',
  'src/features/advice/components/UpcomingWork.tsx',
  'src/features/calendar/components/CalendarSync.tsx',
  'src/features/calendar/components/CalendarSyncFilters.tsx',
  'src/features/catalogue/mulch-materials/components/MulchCataloguePanel.tsx',
  'src/features/catalogue/mulch-materials/components/MulchTypeDetail.tsx',
  'src/features/catalogue/plants/components/CropDetailsSection.tsx',
  'src/features/catalogue/plants/components/PlantCatalogueEditor.tsx',
  'src/features/catalogue/plants/components/PlantDetailContent.tsx',
  'src/features/catalogue/plants/components/PlantRemovalDialog.tsx',
  'src/features/catalogue/products/components/GroundCatalogueForm.tsx',
  'src/features/catalogue/products/components/GroundCataloguePanel.tsx',
  'src/features/catalogue/reference/components/ReferenceForm.tsx',
  'src/features/catalogue/reference/components/ReferenceRemovalDialog.tsx',
  'src/features/catalogue/seed-mixtures/components/SeedMixturePanel.tsx',
  'src/features/catalogue/transfer/components/CatalogueTransferPanel.tsx',
  'src/features/composters/components/FillHistory.tsx',
  'src/features/garden-workspace/components/header/GardenSettingsSection.tsx',
  'src/features/garden-workspace/components/screens/WorkspaceFullCalendar.tsx',
  'src/features/gardens/components/GardenSharingPanel.tsx',
  'src/features/notes/components/NoteForm.tsx',
  'src/features/notes/components/NotePhoto.tsx',
  'src/features/notes/components/NotesFeed.tsx',
  'src/features/planning/components/DraftActivityPlanner.tsx',
];

// Where the reload policy is set: it tells the query library that the window has its focus back.
const querySetUp = 'src/app/queryClient.ts';

// The app's one clock: it listens for focus to learn that the day changed while the window was away.
const clock = 'src/shared/hooks/useToday.ts';

test('no component file imports from a data module', () => {
  assert.deepEqual(
    repositoryImports(),
    componentsThatImportData,
    'Read through a query hook of the feature. A file that no longer imports a data module is deleted from the list.',
  );
});

test('only the query set-up and the one clock listen for the window focus', () => {
  assert.deepEqual(
    focusListeners(),
    [querySetUp, clock],
    'The query set-up reloads on focus, and a part that needs today reads useToday. Nothing else listens.',
  );
});

test('the checks catch a component that imports a repository, an error table or a type, and a focus listener', () => {
  const files = {
    'src/features/notes/components/NotesFeed.tsx': "import { listNotes } from '@/features/notes/api/noteRepository';",
    'src/features/notes/components/NotePhoto.tsx': "import { loadPhoto } from '@/shared/photos/photoRepository';",
    'src/features/account/components/AuthScreen.tsx': "import { authTexts } from '@/features/account/api/authErrors';",
    'src/features/composters/components/FillHistory.tsx':
      "import type { FillPage } from '@/features/composters/api/composterRepository';",
    'src/features/notes/components/NoteForm.tsx': "import { useNotes } from '@/features/notes/hooks/useNotes';",
    'src/features/notes/hooks/useNotes.ts': [
      "import { listNotes } from '@/features/notes/api/noteRepository';",
      "window.addEventListener('focus', reload);",
    ].join('\n'),
    'src/features/planning/hooks/useToday.ts': "document.addEventListener( 'visibilitychange', update);",
    'src/shared/ui/TextField.tsx': "input.addEventListener('focusin', select);",
  };
  const read = (path) => files[path];

  assert.deepEqual(repositoryImports(Object.keys(files).sort(), read), [
    'src/features/account/components/AuthScreen.tsx',
    'src/features/composters/components/FillHistory.tsx',
    'src/features/notes/components/NotePhoto.tsx',
    'src/features/notes/components/NotesFeed.tsx',
  ]);
  assert.deepEqual(focusListeners(Object.keys(files).sort(), read), [
    'src/features/notes/hooks/useNotes.ts',
    'src/features/planning/hooks/useToday.ts',
  ]);
});

test(
  'the garden settings save through their hook, so their section imports no data module',
  { todo: 'red: the settings section saves the name and the location itself (Stage 6)' },
  () => {
    const section = (path) => path.endsWith('/GardenSettingsSection.tsx');
    assert.deepEqual(
      repositoryImports(),
      componentsThatImportData.filter((path) => !section(path)),
    );
  },
);
