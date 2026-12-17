/*
 * The kit (src/shared/ui) and useSave are the one way to draw a button, a part that opens and
 * closes, a status or alert line and a field, and to run a save. Each check here holds the
 * files that still do one of these by hand: a list that may only get shorter, as each screen
 * is rebuilt on the parts. See docs/code-style.md, "React", and docs/follow-ups.md,
 * "Stage 6. Rebuild".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSource, readSource, sourceFiles, walk } from '../support/source-tree.mjs';

const kit = 'src/shared/ui/';

// The files outside the kit that draw a `<button>` of their own.
const rawButtons = [
  'src/features/actual-state/components/AgendaEntry.tsx',
  'src/features/actual-state/components/CalendarAgenda.tsx',
  'src/features/actual-state/components/CalendarPanelActions.tsx',
  'src/features/actual-state/components/RecordedAreaAside.tsx',
  'src/features/calendar/components/CalendarSyncFilters.tsx',
  'src/features/calendar/components/MonthDay.tsx',
  'src/features/calendar/components/MonthHeader.tsx',
  'src/features/calendar/components/WorkAgenda.tsx',
  'src/features/catalogue/components/CatalogueNavigation.tsx',
  'src/features/catalogue/localization/components/CatalogueLanguageButton.tsx',
  'src/features/catalogue/plants/components/CalendarEntryEditor.tsx',
  'src/features/catalogue/plants/components/CropCalendarSection.tsx',
  'src/features/catalogue/plants/components/CropEditorFooter.tsx',
  'src/features/catalogue/plants/components/EditorRowHeader.tsx',
  'src/features/catalogue/plants/components/RelationshipEntry.tsx',
  'src/features/catalogue/plants/components/RelationshipGroup.tsx',
  'src/features/catalogue/reference/components/CalendarOwnerCard.tsx',
  'src/features/garden-workspace/components/PlanDraftPrompt.tsx',
  'src/features/garden-workspace/components/TimelineFeedback.tsx',
  'src/features/garden-workspace/components/header/WorkspaceDraftButtons.tsx',
  'src/features/garden-workspace/components/header/WorkspaceNotesButton.tsx',
  'src/features/garden-workspace/components/header/WorkspacePlanButton.tsx',
  'src/features/garden-workspace/components/header/WorkspaceTitle.tsx',
  'src/features/garden-workspace/components/header/WorkspaceViewToggle.tsx',
  'src/features/garden-workspace/components/phone/PhoneActivityList.tsx',
  'src/features/garden-workspace/components/phone/PhoneTabBar.tsx',
  'src/features/gardens/components/GardensPicker.tsx',
  'src/features/guide/components/GuideTopicList.tsx',
  'src/features/layout-editor/bed/components/BedPageNotices.tsx',
  'src/features/layout-editor/camera/components/CanvasControl.tsx',
  'src/features/layout-editor/garden/components/GardenEditorCanvas.tsx',
  'src/features/layout-editor/planting/components/CropSearchField.tsx',
  'src/features/planning/components/DraftCalendar.tsx',
  'src/features/planning/components/cards/SowingDateCard.tsx',
  'src/features/planning/components/timing/DateChoice.tsx',
  'src/features/planning/components/work/PositionPoint.tsx',
  'src/features/planning/components/work/TaskWorkFields.tsx',
  'src/shared/navigation/WorkspaceNav.tsx',
  'src/shared/theme/ThemeToggle.tsx',
];

// The files that keep a `<button>` of their own for good, each with its reason. The check of
// the buttons leaves them alone.
const ownButtons = {
  'src/shared/navigation/WorkspaceNav.tsx':
    'The menu button: dots or a word by the width, tied to the menu it opens, with a ref the menu returns focus to.',
  'src/shared/theme/ThemeToggle.tsx':
    'The theme chip: a round chip with its own border and fill, drawn before a garden is open.',
};

// The four screens that move onto the kit's link look and its list row.
const movingOntoTheKit = [
  'src/features/calendar/components/CalendarSyncFilters.tsx',
  'src/features/catalogue/components/CatalogueNavigation.tsx',
  'src/features/gardens/components/GardensPicker.tsx',
  'src/features/guide/components/GuideTopicList.tsx',
];

// The files that draw a `<details>` of their own.
const rawDisclosures = [
  'src/features/actual-state/components/PlantStatistics.tsx',
  'src/features/catalogue/plants/components/PlantDetailLinks.tsx',
  'src/features/catalogue/reference/components/CalendarProfileSummary.tsx',
  'src/features/catalogue/reference/components/CalendarSettings.tsx',
  'src/features/garden-workspace/components/phone/PhoneBedAreas.tsx',
  'src/features/garden-workspace/components/phone/PhoneFullSelection.tsx',
  'src/features/layout-editor/area/components/AreaMulchLayers.tsx',
  'src/features/layout-editor/bed/components/inspector/BedAreaControls.tsx',
  'src/features/layout-editor/garden/components/GardenRecap.tsx',
  'src/features/layout-editor/planting/components/PlantClearanceFields.tsx',
  'src/features/planning/components/DraftActivityDisclosure.tsx',
  'src/features/planning/components/DraftActivityGroups.tsx',
  'src/features/planning/components/ReviewSchedule.tsx',
  'src/features/planning/components/cards/TransplantBatchForm.tsx',
  'src/features/planning/components/rows/DraftRowDetails.tsx',
  'src/features/planning/components/rows/PreparationAmendments.tsx',
  'src/features/planning/components/timing/ActivityCalendar.tsx',
  'src/features/planning/components/work/TaskWorkPreview.tsx',
];

// The files outside the kit with a status or alert role on an element of their own (`<p>`, `<div>`, `<span>`…).
const rawStatusLines = [
  'src/features/actual-state/components/ComposterEditor.tsx',
  'src/features/actual-state/components/MissingInspection.tsx',
  'src/features/actual-state/components/OutcomePlantTools.tsx',
  'src/features/actual-state/components/PlantStatistics.tsx',
  'src/features/actual-state/components/ReadOnlyBed.tsx',
  'src/features/actual-state/components/SeedbedRecordPreview.tsx',
  'src/features/advice/components/AreaCropIdeas.tsx',
  'src/features/advice/components/BedSuggestions.tsx',
  'src/features/advice/components/UpcomingWork.tsx',
  'src/features/calendar/components/CalendarSync.tsx',
  'src/features/calendar/components/WorkCalendar.tsx',
  'src/features/catalogue/localization/components/CatalogueLanguageDialog.tsx',
  'src/features/catalogue/localization/components/LanguageForm.tsx',
  'src/features/catalogue/mulch-materials/components/MulchCataloguePanel.tsx',
  'src/features/catalogue/mulch-materials/components/MulchTypeForm.tsx',
  'src/features/catalogue/plants/components/CropEditorFooter.tsx',
  'src/features/catalogue/plants/components/CropLoading.tsx',
  'src/features/catalogue/plants/components/PlantCataloguePanel.tsx',
  'src/features/catalogue/plants/components/PlantDetailContent.tsx',
  'src/features/catalogue/plants/components/PlantEntryForm.tsx',
  'src/features/catalogue/products/components/GroundCatalogueForm.tsx',
  'src/features/catalogue/products/components/GroundCataloguePanel.tsx',
  'src/features/catalogue/reference/components/GrowingCalendar.tsx',
  'src/features/catalogue/reference/components/ReferenceForm.tsx',
  'src/features/catalogue/reference/components/ReferenceLoadState.tsx',
  'src/features/catalogue/seed-mixtures/components/MixtureComponentFields.tsx',
  'src/features/catalogue/seed-mixtures/components/SeedMixtureForm.tsx',
  'src/features/catalogue/seed-mixtures/components/SeedMixturePanel.tsx',
  'src/features/garden-workspace/components/TimelineFeedback.tsx',
  'src/features/garden-workspace/components/phone/PhoneActivityDetail.tsx',
  'src/features/garden-workspace/components/phone/PhoneAgendaTab.tsx',
  'src/features/garden-workspace/components/phone/PhoneDetailScreen.tsx',
  'src/features/garden-workspace/components/phone/PhoneNoteSaved.tsx',
  'src/features/garden-workspace/components/phone/PhoneRecapTab.tsx',
  'src/features/garden-workspace/components/phone/PhoneRetry.tsx',
  'src/features/gardens/components/GardenSaveFeedback.tsx',
  'src/features/layout-editor/bed/components/BedEditorHeader.tsx',
  'src/features/layout-editor/bed/components/BedPageNotices.tsx',
  'src/features/layout-editor/bed/components/BedTouchActions.tsx',
  'src/features/layout-editor/bed/components/inspector/BedEditorInspector.tsx',
  'src/features/layout-editor/bed/components/inspector/BedRecap.tsx',
  'src/features/layout-editor/garden/components/GardenDimensionsForm.tsx',
  'src/features/layout-editor/garden/components/GardenEditorCanvas.tsx',
  'src/features/layout-editor/garden/components/GardenRecap.tsx',
  'src/features/layout-editor/planting/components/PlantingSummary.tsx',
  'src/features/planning/components/DraftActivityPlanner.tsx',
  'src/features/planning/components/PlanActivityList.tsx',
  'src/features/planning/components/PlanDraftStatus.tsx',
  'src/features/planning/components/RecordedPlan.tsx',
  'src/features/planning/components/cards/TransplantDaySowing.tsx',
  'src/features/planning/components/rows/AmendmentEntry.tsx',
  'src/features/planning/components/rows/PreparationAmendments.tsx',
  'src/features/planning/components/timing/ActivityDateAdvice.tsx',
  'src/features/planning/components/work/GreenManureCutAdvice.tsx',
  'src/features/planning/components/work/TransplantPositionPicker.tsx',
];

// The files with an input, select or textarea whose class list sets 14 px text.
const smallFields = [
  'src/features/actual-state/components/CalendarDaySection.tsx',
  'src/features/planning/components/work/TaskWorkFields.tsx',
];

// The files with a save guard written by hand: a `finally`, or a promise's `.finally()`, that sets a pending flag back.
const handGuards = [
  'src/features/actual-state/components/PlantOutcomeForm.tsx',
  'src/features/actual-state/hooks/useDialogSave.ts',
  'src/features/calendar/hooks/useCalendarSubscription.ts',
  'src/features/calendar/hooks/useOpenEntry.ts',
  'src/features/calendar/hooks/useWorkLoad.ts',
  'src/features/catalogue/mulch-materials/hooks/useMulchTypeForm.ts',
  'src/features/catalogue/plants/hooks/useCropSave.ts',
  'src/features/catalogue/plants/hooks/useEntrySave.ts',
  'src/features/catalogue/products/hooks/useGroundEntryForm.ts',
  'src/features/catalogue/reference/hooks/useReferenceSave.ts',
  'src/features/catalogue/seed-mixtures/hooks/useSeedMixtureForm.ts',
  'src/features/catalogue/transfer/components/CatalogueTransferPanel.tsx',
  'src/features/composters/components/ComposterForm.tsx',
  'src/features/composters/hooks/useFillReadings.ts',
  'src/features/garden-workspace/hooks/useInspectionMoves.ts',
  'src/features/garden-workspace/hooks/useWorkspaceRequests.ts',
  'src/features/gardens/components/GardensPicker.tsx',
  'src/features/gardens/hooks/useGardenMembers.ts',
  'src/features/gardens/hooks/useGardens.ts',
  'src/features/layout-editor/bed/hooks/useBedLeave.ts',
  'src/features/notes/hooks/useNoteForm.ts',
  'src/features/planning/components/PlanDraftStatus.tsx',
  'src/features/planning/hooks/useDraftSave.ts',
  'src/features/planning/hooks/useRecording.ts',
  'src/features/planning/hooks/useScheduledEdits.ts',
  'src/features/planning/hooks/useScheduling.ts',
  'src/features/planning/hooks/useUnplan.ts',
  'src/features/seedbed/hooks/useAdjustmentSave.ts',
  'src/shared/navigation/WorkspaceNavigation.tsx',
];

// What a `finally` of a save guard does, as a statement or a promise's `.finally()`: it calls a
// state setter, clears a ref or reports the pending flag.
const setsFlagBack = /\bset[A-Z]\w*\(|\.current = |[pP]ending\w*\(/;

const fieldElements = new Set(['input', 'select', 'textarea']);

/** The files that do by hand what the kit and useSave do, by kind, each file once and in order. */
export function handMade(paths = sourceFiles(), read = readSource) {
  const found = { rawButtons: [], rawDisclosures: [], rawStatusLines: [], smallFields: [], handGuards: [] };
  const note = (kind, path) => {
    if (!found[kind].includes(path)) found[kind].push(path);
  };
  for (const path of paths) {
    const text = read(path);
    walk(parseSource(path, text), (node) => {
      if (node.type === 'TryStatement' && node.finalizer) {
        if (setsFlagBack.test(text.slice(node.finalizer.start, node.finalizer.end))) note('handGuards', path);
      }
      const finallyCall = node.type === 'CallExpression' && node.callee.property?.name === 'finally';
      if (finallyCall && node.arguments.some((item) => setsFlagBack.test(text.slice(item.start, item.end))))
        note('handGuards', path);
      if (node.type !== 'JSXOpeningElement' || node.name.type !== 'JSXIdentifier') return;
      const name = node.name.name;
      // The text of an attribute's value, as written.
      const written = (attribute) => {
        const value = node.attributes.find(
          (item) => item.type === 'JSXAttribute' && item.name.name === attribute,
        )?.value;
        return value ? text.slice(value.start, value.end) : '';
      };
      if (name === 'button' && !path.startsWith(kit)) note('rawButtons', path);
      if (name === 'details' && path !== `${kit}Disclosure.tsx`) note('rawDisclosures', path);
      const intrinsic = /^[a-z]/.test(name);
      if (intrinsic && !path.startsWith(kit) && /\b(?:status|alert)\b/.test(written('role')))
        note('rawStatusLines', path);
      if (fieldElements.has(name) && /\btext-sm\b/.test(written('className'))) note('smallFields', path);
    });
  }
  return found;
}

const found = handMade();

const shorter = 'A file that no longer does is deleted from the list.';

test('only the listed files draw a button of their own', () => {
  assert.deepEqual(
    found.rawButtons,
    rawButtons,
    `A button is the kit's Button or IconButton, which carry the size, the focus ring and the name. ${shorter}`,
  );
});

test('only the listed files draw a disclosure of their own', () => {
  assert.deepEqual(
    found.rawDisclosures,
    rawDisclosures,
    `A part that opens and closes is the kit's Disclosure. ${shorter}`,
  );
});

test('only the listed files put a status or alert role on an element of their own', () => {
  assert.deepEqual(
    found.rawStatusLines,
    rawStatusLines,
    `A line that says what happens is the kit's StatusText, with \`alert\` for what went wrong. ${shorter}`,
  );
});

test('only the listed files give a field text of 14 px', () => {
  assert.deepEqual(
    found.smallFields,
    smallFields,
    `A field is a kit field, or takes plainInput: under 16 px an iPhone zooms in on it. ${shorter}`,
  );
});

test('only the listed files write a save guard by hand', () => {
  assert.deepEqual(
    found.handGuards,
    handGuards,
    `A save runs through useSave (src/shared/hooks/useSave.ts): one run at a time, the failure held. ${shorter}`,
  );
});

test('the checks find each thing done by hand, and leave the kit and its users alone', () => {
  const files = {
    'src/features/notes/components/NoteCard.tsx': [
      'export function NoteCard() {',
      '  return (',
      '    <details>',
      '      <summary>More</summary>',
      '      <button type="button" onClick={open}>Open</button>',
      "      <p role={failed ? 'alert' : 'status'}>{message}</p>",
      '      <input className={`rounded ${wide} text-sm`} />',
      '    </details>',
      '  );',
      '}',
    ].join('\n'),
    'src/features/notes/hooks/useNoteSave.ts': [
      'export async function save(): Promise<void> {',
      '  setPending(true);',
      '  try {',
      '    await send();',
      '  } finally {',
      '    setPending(false);',
      '  }',
      '}',
    ].join('\n'),
    'src/features/notes/components/NoteList.tsx': [
      'export function NoteList() {',
      '  return (',
      '    <Disclosure title="More">',
      '      <Button onClick={open}>Open</Button>',
      '      <StatusText alert>{message}</StatusText>',
      '      <ErrorText role="alert">{message}</ErrorText>',
      '      <p className="text-sm">{t("notes.status")}</p>',
      '      <input className={plainInput} />',
      '    </Disclosure>',
      '  );',
      '}',
    ].join('\n'),
    'src/shared/photos/readPhoto.ts': [
      'export async function readPhoto(): Promise<void> {',
      '  try {',
      '    await draw();',
      '  } finally {',
      '    image.close();',
      '  }',
      '}',
    ].join('\n'),
    'src/shared/ui/Button.tsx': 'export function Button() {\n  return <button />;\n}',
    'src/shared/ui/StatusText.tsx': 'export function StatusText() {\n  return <p role="status" />;\n}',
    'src/shared/ui/Disclosure.tsx': 'export function Disclosure() {\n  return <details />;\n}',
  };
  assert.deepEqual(
    handMade(Object.keys(files), (path) => files[path]),
    {
      rawButtons: ['src/features/notes/components/NoteCard.tsx'],
      rawDisclosures: ['src/features/notes/components/NoteCard.tsx'],
      rawStatusLines: ['src/features/notes/components/NoteCard.tsx'],
      smallFields: ['src/features/notes/components/NoteCard.tsx'],
      handGuards: ['src/features/notes/hooks/useNoteSave.ts'],
    },
  );
});

test('the checks find a status or alert on any element, and a guard set back in a promise', () => {
  const files = {
    'src/features/notes/components/NoteFeedback.tsx': [
      'export function NoteFeedback() {',
      '  return (',
      '    <>',
      '      <div role="alert">{error}</div>',
      '      <span role="status">{message}</span>',
      '    </>',
      '  );',
      '}',
    ].join('\n'),
    'src/features/notes/hooks/useNoteDelete.ts': [
      'export function remove(): Promise<void> {',
      '  setPending(true);',
      '  return send().finally(() => setPending(false));',
      '}',
    ].join('\n'),
    'src/features/notes/hooks/useNoteRead.ts': 'export const read = () => load().finally(() => image.close());',
  };
  const { rawStatusLines: lines, handGuards: guards } = handMade(Object.keys(files), (path) => files[path]);
  assert.deepEqual(lines, ['src/features/notes/components/NoteFeedback.tsx']);
  assert.deepEqual(guards, ['src/features/notes/hooks/useNoteDelete.ts']);
});

test(
  'only the listed files and the named exceptions draw a button of their own',
  { todo: 'red: four screens wait for the link look and the list row, and the check knows no exception (Stage 6)' },
  () => {
    const left = rawButtons.filter((path) => !movingOntoTheKit.includes(path) && !(path in ownButtons));
    assert.equal(left.length, 33);
    assert.deepEqual(handMade(sourceFiles(), readSource, ownButtons).rawButtons, left);
  },
);

test(
  'a named exception keeps its own button, and a file that is not named is still caught',
  { todo: 'red: the check knows no exception (Stage 6)' },
  () => {
    const files = {
      'src/shared/navigation/WorkspaceNav.tsx': 'export function WorkspaceNav() {\n  return <button />;\n}',
      'src/shared/navigation/WorkspaceMenu.tsx': 'export function WorkspaceMenu() {\n  return <button />;\n}',
    };
    const exceptions = { 'src/shared/navigation/WorkspaceNav.tsx': 'The menu button.' };
    const { rawButtons: buttons } = handMade(Object.keys(files), (path) => files[path], exceptions);
    assert.deepEqual(buttons, ['src/shared/navigation/WorkspaceMenu.tsx']);
  },
);

test(
  'every named exception says why, and still draws a button of its own',
  { todo: 'red: the check knows no exception (Stage 6)' },
  () => {
    for (const [path, reason] of Object.entries(ownButtons)) {
      assert.ok(reason.length > 20, `${path} says why it keeps its own button`);
      assert.ok(found.rawButtons.includes(path) === false, `${path} is off the list of files to move`);
      assert.deepEqual(
        handMade([path]).rawButtons,
        [path],
        `${path} no longer draws a button: take it off the exceptions`,
      );
    }
  },
);
