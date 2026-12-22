/*
 * The React Compiler keeps every value of a component or a hook, so a `useMemo` or a
 * `useCallback` written by hand needs a reason: a cost, or a value whose identity an effect, a
 * store or a context reads. The reason is the comment just above it, after "Kept by hand:".
 * This test holds the files that keep one, with how many: the list may only get shorter.
 * See docs/code-style.md, "React".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

const memoCall = /\buse(?:Memo|Callback)\s*\(/;
const comment = /^\s*(?:\/\/|\/\*|\*)/;
const reason = /^\s*\/\/ Kept by hand: \S.*$/;
const lineComment = /^\s*\/\//;

// The files with a hand-written memo, and how many each has.
const kept = {
  'src/features/account/components/AuthServiceProvider.tsx': 1,
  'src/features/actual-state/components/GardenCalendar.tsx': 1,
  'src/features/actual-state/hooks/useTransplantRecording.ts': 1,
  'src/features/advice/components/AreaIdeas.tsx': 1,
  'src/features/advice/components/BedCropIdeas.tsx': 1,
  'src/features/advice/hooks/useBedSuggestions.ts': 3,
  'src/features/calendar/hooks/useHarvestCalendar.ts': 3,
  'src/features/catalogue/localization/hooks/useCatalogueTranslations.ts': 1,
  'src/features/drafts/hooks/useDraftHistory.ts': 1,
  'src/features/garden-workspace/hooks/useWorkspaceScreens.ts': 3,
  'src/features/layout-editor/bed/components/drawing/BedLabel.tsx': 1,
  'src/features/layout-editor/bed/hooks/useBedEditor.ts': 2,
  'src/features/layout-editor/garden/components/GardenGrid.tsx': 1,
  'src/features/layout-editor/garden/components/GardenRecap.tsx': 1,
  'src/features/layout-editor/mulch/components/MulchMarks.tsx': 1,
  'src/features/layout-editor/planting/hooks/CropColorContext.tsx': 1,
  'src/features/planning/components/rows/PreparationAmendments.tsx': 1,
  'src/features/planning/hooks/usePlanView.ts': 1,
  'src/shared/i18n/I18nProvider.tsx': 1,
  'src/shared/navigation/WorkspaceNavigation.tsx': 2,
  'src/shared/navigation/pageBackContext.ts': 1,
};

/** The hand-written memos of the app, counted by file, and those with no reason above them, as `path:line`. */
export function handWrittenMemos(paths = sourceFiles(), read = readSource) {
  const found = { files: {}, unexplained: [] };
  for (const path of paths) {
    const lines = read(path).split('\n');
    for (const [index, line] of lines.entries()) {
      if (!memoCall.test(line) || comment.test(line) || /^\s*import\b/.test(line)) continue;
      found.files[path] = (found.files[path] ?? 0) + 1;
      // The comment just above, which may take several lines, starts with the reason.
      let first = index - 1;
      while (lineComment.test(lines[first - 1] ?? '') && lineComment.test(lines[first] ?? '')) first -= 1;
      if (!reason.test(lines[first] ?? '')) found.unexplained.push(`${path}:${index + 1}`);
    }
  }
  return found;
}

const listedMemos = { todo: 'red: a memo written with its type, and the three the review found (Stage 6zm)' };

test('only the listed files keep a hand-written memo, each with its reason', listedMemos, () => {
  const { files, unexplained } = handWrittenMemos();
  assert.deepEqual(
    unexplained,
    [],
    'Write the reason on the line above: `// Kept by hand: measuring text needs a canvas.` Or let the compiler keep the value.',
  );
  assert.deepEqual(
    files,
    kept,
    'A new memo needs a cost or an identity something reads: add it here with its reason. A memo that goes leaves the list.',
  );
});

const typedMemo = { todo: 'red: a memo written with its type is a memo (Stage 6zm)' };

test('the check counts a memo, and finds one with no reason above it', typedMemo, () => {
  const files = {
    'src/features/x/hooks/useX.ts': [
      "import { useCallback, useMemo } from 'react';",
      '',
      'export function useX(plan: Plan) {',
      '  // Kept by hand: the check lays out every row of the plan,',
      '  // which a long plan makes slow.',
      '  const checked = useMemo(() => check(plan), [plan]);',
      '  // The plan, checked.',
      '  const again = useCallback(() => check(plan), [plan]);',
      '  // useMemo(() => plan) in a comment is not one.',
      '  const typed = useMemo<Plan>(() => plan, [plan]);',
      '  return { checked, again, typed };',
      '}',
    ].join('\n'),
  };
  assert.deepEqual(
    handWrittenMemos(Object.keys(files), (path) => files[path]),
    {
      files: { 'src/features/x/hooks/useX.ts': 3 },
      unexplained: ['src/features/x/hooks/useX.ts:8', 'src/features/x/hooks/useX.ts:10'],
    },
  );
});
