/*
 * The build stops on a function the React Compiler cannot compile. The functions it could not
 * compile when it was turned on carry the line that leaves them out, `'use no memo'`, with the
 * reason on the line above. This test holds the list of those files: it may only get shorter,
 * as each function is rewritten in a shape the compiler takes. See docs/follow-ups.md,
 * "Stage 6. Rebuild".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

// The directive alone on its line, or with a comment after it: it leaves the function out all the same.
const optOut = /^[ \t]*(['"])use no (?:memo|forget)\1;?[ \t]*(?:\/\/.*|\/\*.*\*\/[ \t]*)?$/;
const reason = /^[ \t]*\/\/ The React Compiler cannot compile this: \S.*\.$/;

// The files with a function left out of the compiler. A file with two such functions is listed twice.
const leftOut = [
  'src/features/actual-state/components/PlantOutcomeForm.tsx',
  'src/features/actual-state/hooks/useDialogSave.ts',
  'src/features/calendar/hooks/useCalendarSubscription.ts',
  'src/features/calendar/hooks/useOpenEntry.ts',
  'src/features/calendar/hooks/useWorkLoad.ts',
  'src/features/catalogue/localization/components/LanguageForm.tsx',
  'src/features/catalogue/mulch-materials/components/MulchTypeForm.tsx',
  'src/features/catalogue/mulch-materials/hooks/useMulchTypeForm.ts',
  'src/features/catalogue/plants/hooks/useCropSave.ts',
  'src/features/catalogue/plants/hooks/useEntrySave.ts',
  'src/features/catalogue/products/components/GroundCatalogueForm.tsx',
  'src/features/catalogue/products/hooks/useGroundEntryForm.ts',
  'src/features/catalogue/reference/hooks/useReferenceSave.ts',
  'src/features/catalogue/seed-mixtures/components/SeedMixtureForm.tsx',
  'src/features/catalogue/seed-mixtures/hooks/useSeedMixtureForm.ts',
  'src/features/catalogue/transfer/components/CatalogueTransferPanel.tsx',
  'src/features/composters/components/ComposterForm.tsx',
  'src/features/composters/hooks/useFillReadings.ts',
  'src/features/drafts/hooks/useDraftPickerView.ts',
  'src/features/garden-workspace/components/phone/PhoneDetailScreen.tsx',
  'src/features/garden-workspace/hooks/useDraftChoice.ts',
  'src/features/garden-workspace/hooks/useWorkspaceRequests.ts',
  'src/features/garden-workspace/hooks/useWorkspaceSaves.ts',
  'src/features/gardens/hooks/useGardens.ts',
  'src/features/layout-editor/bed/hooks/useBedLeave.ts',
  'src/features/notes/components/GardenNotes.tsx',
  'src/features/notes/components/NoteForm.tsx',
  'src/features/notes/components/PhoneNotesPage.tsx',
  'src/features/notes/hooks/useNoteForm.ts',
  'src/features/planning/components/ReviewSchedule.tsx',
  'src/features/planning/hooks/useDraftSave.ts',
  'src/features/planning/hooks/usePlanRows.ts',
  'src/features/planning/hooks/usePlannerFocus.ts',
  'src/features/planning/hooks/useRecording.ts',
  'src/features/planning/hooks/useScheduledEdits.ts',
  'src/features/planning/hooks/useScheduling.ts',
  'src/features/planning/hooks/useScopeEdits.ts',
  'src/features/planning/hooks/useUnplan.ts',
  'src/features/seedbed/hooks/useAdjustmentSave.ts',
  'src/shared/navigation/WorkspaceNavigation.tsx',
];

/** The opt-out lines of the app, as the `files` they are in, and those with no reason above them, as `path:line`. */
export function compilerOptOuts(paths = sourceFiles(), read = readSource) {
  const found = { files: [], unexplained: [] };
  for (const path of paths) {
    const lines = read(path).split('\n');
    for (const [index, line] of lines.entries()) {
      if (!optOut.test(line)) continue;
      found.files.push(path);
      if (!reason.test(lines[index - 1] ?? '')) found.unexplained.push(`${path}:${index + 1}`);
    }
  }
  return found;
}

test('only the listed functions are left out of the React Compiler, each with its reason', () => {
  const { files, unexplained } = compilerOptOuts();
  assert.deepEqual(
    unexplained,
    [],
    'Write the reason on the line above: `// The React Compiler cannot compile this: a `try` with `finally`.`',
  );
  assert.deepEqual(
    files,
    leftOut,
    'A new function must compile: write it in a shape the compiler takes. A function that now compiles is deleted from the list.',
  );
});

test('the check finds an opt-out with a comment after it, whose reason belongs on the line above', () => {
  const files = {
    'src/features/notes/hooks/useNoteDelete.ts': [
      'export function useNoteDelete(): Save {',
      "  'use no memo'; // The React Compiler cannot compile this: a `try` with `finally`.",
      "  'use no memo' /* later */",
      '}',
    ].join('\n'),
  };
  assert.deepEqual(
    compilerOptOuts(Object.keys(files), (path) => files[path]),
    {
      files: ['src/features/notes/hooks/useNoteDelete.ts', 'src/features/notes/hooks/useNoteDelete.ts'],
      unexplained: ['src/features/notes/hooks/useNoteDelete.ts:2', 'src/features/notes/hooks/useNoteDelete.ts:3'],
    },
  );
});

test('the check finds an opt-out line, and one that gives no reason', () => {
  const files = {
    'src/features/notes/hooks/useNoteSave.ts': [
      'export function useNoteSave(): Save {',
      '  // The React Compiler cannot compile this: a `try` with `finally`.',
      "  'use no memo';",
      '  const [saving, setSaving] = useState(false);',
      '}',
      'export function useNoteLoad(): Load {',
      '  // Later.',
      "  'use no memo';",
      '}',
    ].join('\n'),
    'src/features/notes/components/NoteList.tsx': [
      'export function NoteList() {',
      '  "use no forget"',
      "  return <p>{t('use no memo')}</p>;",
      '}',
    ].join('\n'),
    'src/features/notes/components/NoteCard.tsx': 'export function NoteCard() {\n  return <p />;\n}',
  };
  assert.deepEqual(
    compilerOptOuts(Object.keys(files), (path) => files[path]),
    {
      files: [
        'src/features/notes/hooks/useNoteSave.ts',
        'src/features/notes/hooks/useNoteSave.ts',
        'src/features/notes/components/NoteList.tsx',
      ],
      unexplained: ['src/features/notes/hooks/useNoteSave.ts:8', 'src/features/notes/components/NoteList.tsx:2'],
    },
  );
});

test(
  "the workspace's saves, the seedbed loss and the note form are compiled",
  { todo: 'red: they guard their saves with a try and finally (Stage 6)' },
  () => {
    const compiled = [
      'src/features/garden-workspace/hooks/useWorkspaceRequests.ts',
      'src/features/garden-workspace/hooks/useWorkspaceSaves.ts',
      'src/features/notes/hooks/useNoteForm.ts',
      'src/features/seedbed/hooks/useAdjustmentSave.ts',
    ];
    assert.deepEqual(
      compilerOptOuts().files,
      leftOut.filter((path) => !compiled.includes(path)),
    );
  },
);
