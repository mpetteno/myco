/*
 * Data the database owns is read through a query hook of its feature, so a component file
 * imports no repository, and nothing reloads data by listening for the window's focus: the
 * query set-up owns that policy. Both lists hold what breaks the rule today and may only
 * shrink. The two files that listen for focus only to learn that the day changed are named
 * apart, until one shared "today" replaces them.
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
  'src/features/account/components/AccountPanel.tsx',
  'src/features/account/components/AuthScreen.tsx',
  'src/features/account/components/AuthServiceProvider.tsx',
  'src/features/account/components/PasswordChangeScreen.tsx',
  'src/features/actual-state/components/PlantOutcomeForm.tsx',
  'src/features/actual-state/components/SeedbedRecordPreview.tsx',
  'src/features/advice/components/AreaCropIdeas.tsx',
  'src/features/advice/components/UpcomingWork.tsx',
  'src/features/calendar/components/CalendarSync.tsx',
  'src/features/calendar/components/CalendarSyncFilters.tsx',
  'src/features/catalogue/localization/components/CatalogueTranslationsProvider.tsx',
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
  'src/features/planning/components/rows/PreparationAmendments.tsx',
];

// Hooks that reload data when the window regains focus. The garden history query replaces both.
const focusReloaders = [
  'src/features/advice/hooks/useBedSuggestions.ts',
  'src/features/planning/hooks/useAmendmentHistory.ts',
];

// Hooks that listen for focus only to move the clock. Stage 6 makes one shared "today".
const clockListeners = ['src/features/calendar/hooks/useHarvestCalendar.ts', 'src/features/planning/hooks/useToday.ts'];

test('no component file imports from a data module', () => {
  assert.deepEqual(
    repositoryImports(),
    componentsThatImportData,
    'Read through a query hook of the feature. A file that no longer imports a data module is deleted from the list.',
  );
});

test('nothing listens for the window focus outside the named files', () => {
  assert.deepEqual(
    focusListeners(),
    [...focusReloaders, ...clockListeners].sort(),
    'The query set-up reloads on focus. A file that no longer listens is deleted from its list.',
  );
});

test('the checks catch a component that imports a repository, an error table or a type, and a focus listener', () => {
  const files = {
    'src/features/notes/components/NotesFeed.tsx': "import { listNotes } from '@/features/notes/api/noteRepository';",
    'src/features/notes/components/NotePhoto.tsx': "import { loadPhoto } from '@/shared/photos/photoRepository';",
    'src/features/account/components/AuthScreen.tsx':
      "import { authErrorMessage } from '@/features/account/api/authErrors';",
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
