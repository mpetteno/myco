/*
 * A hook does not hand out its setters, and no type carries one: the owner of a piece of
 * state offers actions named for what they do. Two things are read, file by file.
 *
 * - By type: a member or a parameter typed as React's setter, `Dispatch<SetStateAction<…>>`
 *   (`React.` before either or not), a function that takes a `SetStateAction<…>`, or an alias
 *   of either; a parameter counts in a function type too. The word matched is
 *   `SetStateAction`, never `Dispatch` alone, which is also the type of a reducer's `dispatch`,
 *   and never the name `set…`, which a named action may have.
 * - By hook: an exported hook that returns the setter of one of its own `useState` calls,
 *   under any name, also through a variable of its own or a private hook of its file it
 *   returns. This needs the syntax tree: text cannot say what a function returns.
 *
 * Both lists hold what breaks the rule today and may only shrink.
 * See docs/code-style.md, "React", and docs/follow-ups.md, "Stage 6. Rebuild".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSource, readSource, sourceFiles, walk } from '../support/source-tree.mjs';

const isFunction = (node) => /^(?:ArrowFunctionExpression|Function(?:Expression|Declaration))$/.test(node?.type ?? '');

// What has parameters a setter could be typed in: a function, and a function's type.
const hasParameters = (node) =>
  isFunction(node) || /^(?:TSFunctionType|TSMethodSignature|TSCallSignatureDeclaration)$/.test(node.type);

// React's setter, written out, or a function of its shape: it takes what the setter takes and returns nothing.
const rawSetter =
  /^(?:(?:React\.)?Dispatch<\s*(?:React\.)?SetStateAction<|\(\s*\w+\??\s*:\s*(?:React\.)?SetStateAction<[^)]*\)\s*=>\s*void\s*$)/;

/** How many members and parameters of each file are typed as a raw setter, as `{ path: count }`. An exported alias of the setter type counts as one. */
export function rawSetterTypes(files = sourceFiles(), read = readSource) {
  const found = {};
  for (const path of files) {
    const text = read(path);
    if (!text.includes('SetStateAction')) continue;
    const typeText = (annotation) => (annotation ? text.slice(annotation.start, annotation.end) : '');
    const program = parseSource(path, text);
    const aliases = new Set();
    let count = 0;
    walk(program, (node, parent) => {
      if (node.type !== 'TSTypeAliasDeclaration' || !rawSetter.test(typeText(node.typeAnnotation))) return;
      aliases.add(node.id.name);
      // An alias another file can import would carry setters where this check does not look.
      if (parent.type === 'ExportNamedDeclaration') count += 1;
    });
    const isRaw = (annotation) => {
      const written = typeText(annotation?.typeAnnotation);
      return rawSetter.test(written) || aliases.has(written.split('<')[0]);
    };
    walk(program, (node) => {
      if (node.type === 'TSPropertySignature' && isRaw(node.typeAnnotation)) count += 1;
      if (hasParameters(node))
        count += (node.params ?? []).filter((parameter) => isRaw(parameter.typeAnnotation)).length;
    });
    if (count > 0) found[path] = count;
  }
  return found;
}

// The top-level functions of a file named like a hook, and whether each is exported.
function fileHooks(program) {
  return program.body.flatMap((statement) => {
    const exported = statement.type === 'ExportNamedDeclaration';
    const declaration = exported ? statement.declaration : statement;
    const functions =
      declaration?.type === 'VariableDeclaration'
        ? declaration.declarations.map((declarator) => ({ name: declarator.id.name, node: declarator.init }))
        : [{ name: declaration?.id?.name, node: declaration }];
    return functions
      .filter(({ name, node }) => /^use[A-Z0-9]/.test(name ?? '') && isFunction(node))
      .map((hook) => ({ ...hook, exported }));
  });
}

// The setters a hook returns: the second name of one of its own useState pairs, found in what it
// returns, also through a variable of its own and through a hook of `file` it returns the call of.
function returnedSetters(hook, file = new Map(), seen = new Set([hook])) {
  const setters = new Set();
  const locals = new Map();
  walk(hook.body, (node) => {
    const called = node.init?.callee?.property?.name ?? node.init?.callee?.name;
    const setter = node.type === 'VariableDeclarator' && node.id.type === 'ArrayPattern' && node.id.elements[1];
    if (setter?.type === 'Identifier' && called === 'useState') setters.add(setter.name);
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init)
      locals.set(node.id.name, node.init);
  });
  const handed = [];
  const read = (value) => {
    if (value?.type === 'TSAsExpression' || value?.type === 'TSSatisfiesExpression') return read(value.expression);
    if (value?.type === 'Identifier' && setters.has(value.name)) handed.push(value.name);
    else if (value?.type === 'Identifier' && locals.has(value.name)) {
      const init = locals.get(value.name);
      locals.delete(value.name);
      read(init);
    }
    const inner = value?.type === 'CallExpression' ? file.get(value.callee.name) : undefined;
    if (inner && !seen.has(inner)) handed.push(...returnedSetters(inner, file, new Set([...seen, inner])));
    if (value?.type === 'ArrayExpression') value.elements.forEach(read);
    if (value?.type === 'ObjectExpression') value.properties.forEach((property) => read(property.value));
    return undefined;
  };
  // An arrow hook with no braces returns its body.
  if (hook.body.type !== 'BlockStatement') read(hook.body);
  walk(hook.body, (node) => {
    // What a function inside the hook returns is that function's own business.
    if (isFunction(node)) return false;
    if (node.type === 'ReturnStatement') read(node.argument);
    return undefined;
  });
  return handed;
}

/** The exported hooks that return a setter of their own state, as `path hook: setters`. */
export function settersHandedOut(files = sourceFiles(), read = readSource) {
  return files.flatMap((path) => {
    const text = read(path);
    if (!text.includes('useState')) return [];
    const hooks = fileHooks(parseSource(path, text));
    const file = new Map(hooks.map(({ name, node }) => [name, node]));
    return hooks.flatMap(({ name, node, exported }) => {
      if (!exported) return [];
      const handed = returnedSetters(node, file);
      return handed.length > 0 ? [`${path} ${name}: ${handed.join(', ')}`] : [];
    });
  });
}

// What breaks the rule today. A file that stops carrying a raw setter leaves the list, and
// a count only falls. Stage 6 rebuilds these screens and empties both lists.
const rawSetterFiles = {
  'src/features/actual-state/hooks/useInspectionPanels.ts': 2,
  'src/features/calendar/hooks/useOpenEntry.ts': 1,
  'src/features/calendar/hooks/useWorkLoad.ts': 1,
  'src/features/catalogue/plants/hooks/useCropLoad.ts': 1,
  'src/features/catalogue/plants/utils/draftEdits.ts': 1,
  'src/features/garden-workspace/types/workspaceTypes.ts': 40,
  'src/features/layout-editor/area/hooks/useAreaCanvasScene.ts': 1,
  'src/features/layout-editor/bed/hooks/useBedEditor.ts': 2,
  'src/features/layout-editor/bed/hooks/useBedLeave.ts': 2,
  'src/features/layout-editor/bed/hooks/usePlanAutoSave.ts': 1,
  'src/features/layout-editor/garden/hooks/useGardenCanvasState.ts': 2,
  'src/features/layout-editor/garden/hooks/useGardenView.ts': 6,
  'src/features/layout-editor/garden/types/gardenEditor.ts': 2,
  'src/features/layout-editor/garden/utils/gardenViewActions.ts': 2,
  'src/features/planning/hooks/plannerContext.ts': 4,
  'src/features/planning/types/planDraftTypes.ts': 17,
  'src/shared/photos/usePhotoDraft.ts': 1,
};

const hooksWithSetters = [
  'src/app/shell/useWorkspaceDestination.ts useWorkspaceDestination: setPicking',
  'src/features/account/hooks/useCredentials.ts useCredentials: setEmail, setPassword, setConfirmation',
  'src/features/actual-state/hooks/useBedCamera.ts useBedCamera: setPanning',
  'src/features/actual-state/hooks/useCalendarFilters.ts useCalendarFilters: setFilters, setFiltersOpen, setStaged',
  'src/features/actual-state/hooks/useDialogSave.ts useDialogSave: setError',
  'src/features/actual-state/hooks/useInspectionPage.ts useInspectionPage: setSettingsPending',
  'src/features/actual-state/hooks/useInspectionPanels.ts useInspectionPanels: setPanel, setSelected, setSeedbedCrop, setRemoveError, setCommand, setPanning',
  'src/features/actual-state/hooks/useOutcomeMode.ts useOutcomeMode: setKind, setFields',
  'src/features/actual-state/hooks/usePlantPicking.ts usePlantPicking: setPlantArea, setPositions, setSelectedCropKey, setPositionList',
  'src/features/calendar/hooks/useCalendarSubscription.ts useCalendarSubscription: setFilters',
  'src/features/calendar/hooks/useWorkLoad.ts useWorkLoad: setError',
  'src/features/catalogue/plants/hooks/useCropLoad.ts useCropLoad: setDraft',
  'src/features/catalogue/plants/hooks/useEntrySave.ts useEntrySave: setError',
  'src/features/catalogue/reference/hooks/useCalendarFilters.ts useCalendarFilters: setMonth, setAnnual, setSearch, setActivity, setGardenOnly',
  'src/features/catalogue/reference/hooks/useReferenceListState.ts useReferenceListState: setSearch, setMessage',
  'src/features/drafts/hooks/useDraftPickerView.ts useDraftPickerView: setChoice',
  'src/features/garden-workspace/hooks/useDraftState.ts useDraftList: setDrafts, setLoaded, setDraftListError, setRestoreDraftId',
  'src/features/garden-workspace/hooks/useDraftState.ts useDraftSelection: setDraft, setBedToOpen, setEditorRevision',
  'src/features/garden-workspace/hooks/useDraftState.ts useCorrection: setCorrection',
  'src/features/garden-workspace/hooks/useDraftState.ts useWorkspaceDialogs: setAction, setChooserOpen, setDraftActionsOpen, setInspectionCalendar, setDiscard, setRequestedPlan',
  'src/features/garden-workspace/hooks/useEditorReturn.ts useEditorReturn: setReported',
  'src/features/garden-workspace/hooks/usePhoneNavigation.ts usePhoneNavigation: setNoteSaved',
  'src/features/garden-workspace/hooks/useWorkspaceRequests.ts useWorkspaceRequests: setReading, setRefreshing, setError',
  'src/features/garden-workspace/hooks/useWorkspaceRequests.ts useFullCalendar: setFullRevision, setFullSelection',
  'src/features/garden-workspace/hooks/useWorkspaceState.ts useWorkspaceNotes: setNotes, setExternalNoteRevision',
  'src/features/garden-workspace/hooks/useWorkspaceState.ts useWorkspaceView: setPage, setGardenView, setInspection, setActivityReturn, setInspectionBed',
  'src/features/garden-workspace/hooks/useWorkspaceState.ts usePhoneWorkspace: setPhoneInspection, setPhoneBedEdit, setBedDraftError',
  'src/features/garden-workspace/hooks/useWorkspaceState.ts useActualState: setMetadata, setActualGarden, setActualRecord, setActualReadError, setActualAttempt',
  'src/features/garden-workspace/hooks/useWorkspaceState.ts useWorkspaceWork: setTasks, setEvents, setSeedbedEvents, setSeedbedError, setWorkLoaded, setWorkFailure',
  'src/features/layout-editor/area/hooks/useAreaCanvasScene.ts useAreaCanvasScene: setTransient',
  'src/features/layout-editor/bed/hooks/useAreaSelection.ts useAreaSelection: setSelectedId, setResizingId',
  'src/features/layout-editor/bed/hooks/useBedEditor.ts useBedEditor: setError',
  'src/features/layout-editor/bed/hooks/useBedLeave.ts useBedLeave: setConfirmLeave',
  'src/features/layout-editor/bed/hooks/useBedPageTools.ts useBedPageTools: setAdviceView',
  'src/features/layout-editor/garden/hooks/useGardenCanvasState.ts useGardenCanvasState: setPanning, setResizeError',
  'src/features/layout-editor/garden/hooks/useGardenEditor.ts useGardenEditor: setSettingsPending, setAdviceSelection',
  'src/features/layout-editor/garden/hooks/useGardenView.ts useGardenView: setSelectedBedId, setResizingBedId, setEditingBedId, setBedAdvice, setPanel, setHistoryOpen',
  'src/features/notes/hooks/useGardenNotes.ts useGardenNotes: setPending',
  'src/features/planning/hooks/useAmendmentAmount.ts useAmendmentAmount: setAdded',
  'src/features/planning/hooks/usePlanRows.ts usePlanRows: setContext, setSeedbedChanges, setActivityFocus, setInitialRows, setRows, setOverviewDefaults',
  'src/features/planning/hooks/usePlanState.ts usePlanStatus: setPending, setError, setSaved, setActivityStatus, setUnplannedTitle, setInvalidRows',
  'src/features/planning/hooks/usePlanState.ts usePlanProgress: setStagedRemovals, setRemovedLocalBatches, setRefreshContext, setReviewRefreshNeeded, setRecording',
  'src/features/planning/hooks/usePlanState.ts usePlanCards: setTransplantDays, setActiveSowings, setScheduledEdits',
  'src/shared/photos/usePhotoDraft.ts usePhotoDraft: setBlocked',
];

test('no type member and no parameter is typed as a raw setter', () => {
  assert.deepEqual(
    rawSetterTypes(),
    rawSetterFiles,
    'Offer an action named for what it does instead of the setter. A file that is clean now is deleted from the list.',
  );
});

test('no exported hook hands out a setter of its own state', () => {
  assert.deepEqual(
    settersHandedOut(),
    hooksWithSetters,
    'Return an action named for what it does instead of the setter. A hook that is clean now is deleted from the list.',
  );
});

test('the checks catch a setter in a type, behind an alias, in a parameter, and one a hook returns under any name', () => {
  const files = {
    'src/features/x/types/panel.ts': [
      "import type { Dispatch, SetStateAction } from 'react';",
      'type Setter<Value> = Dispatch<SetStateAction<Value>>;',
      'export type Panel = {',
      '  open: boolean;',
      '  setOpen: Dispatch<SetStateAction<boolean>>;',
      '  setTitle: Setter<string>;',
      '  setSaving: (saving: boolean) => void;',
      '  dispatch: Dispatch<PanelEvent>;',
      '};',
      'export function close(setOpen: Dispatch<SetStateAction<boolean>>, title: string): void {',
      '  setOpen(false);',
      '}',
    ].join('\n'),
    'src/features/x/types/shared.ts': [
      "import type { Dispatch, SetStateAction } from 'react';",
      'export type Setter<Value> = Dispatch<SetStateAction<Value>>;',
    ].join('\n'),
    'src/features/x/types/clean.ts':
      'export type Clean = { setOpen: (open: boolean) => void; step: SetStateAction<number> };',
  };
  assert.deepEqual(
    rawSetterTypes(Object.keys(files), (path) => files[path]),
    { 'src/features/x/types/panel.ts': 3, 'src/features/x/types/shared.ts': 1 },
  );

  const hooks = {
    'src/features/x/hooks/usePanel.ts': [
      "import { useState } from 'react';",
      'export function usePanel() {',
      '  const [open, setOpen] = useState(false);',
      '  const [title, setTitle] = React.useState("");',
      '  return { open, setOpen, title, rename: setTitle };',
      '}',
      'export function usePair() {',
      '  const [open, setOpen] = useState(false);',
      '  return [open, setOpen] as const;',
      '}',
      'export const useAlone = () => {',
      '  const [, setRevision] = useState(0);',
      '  return setRevision;',
      '};',
      'export const useShort = (pair = useState(0)) => pair;',
      'export function useToggle() {',
      '  const [open, setOpen] = useState(false);',
      '  const toggle = () => setOpen((current) => !current);',
      '  const reset = () => {',
      '    return setOpen;',
      '  };',
      '  return { open, toggle, reset };',
      '}',
      'function usePrivate() {',
      '  const [open, setOpen] = useState(false);',
      '  return { open, setOpen };',
      '}',
      'export function Panel() {',
      '  const [open, setOpen] = useState(false);',
      '  return { open, setOpen };',
      '}',
    ].join('\n'),
  };
  assert.deepEqual(
    settersHandedOut(Object.keys(hooks), (path) => hooks[path]),
    [
      'src/features/x/hooks/usePanel.ts usePanel: setOpen, setTitle',
      'src/features/x/hooks/usePanel.ts usePair: setOpen',
      'src/features/x/hooks/usePanel.ts useAlone: setRevision',
    ],
  );
});

test("the checks catch React's qualified setter, a function of its shape, one in a function type, and a setter handed out through a variable or a private hook", () => {
  const files = {
    'src/features/x/types/wide.ts': [
      "import type { Dispatch, SetStateAction } from 'react';",
      'export type Wide = {',
      '  setOpen: React.Dispatch<React.SetStateAction<boolean>>;',
      '  setTitle: (title: SetStateAction<string>) => void;',
      '  onReady: (setOpen: Dispatch<SetStateAction<boolean>>) => void;',
      // It records a step to undo and says whether it did: an action, not the setter.
      '  setPlan: (update: SetStateAction<Plan>) => boolean;',
      '};',
    ].join('\n'),
  };
  assert.deepEqual(
    rawSetterTypes(Object.keys(files), (path) => files[path]),
    { 'src/features/x/types/wide.ts': 3 },
  );

  const hooks = {
    'src/features/x/hooks/usePanel.ts': [
      "import { useState } from 'react';",
      'export function usePanel() {',
      '  const [open, setOpen] = useState(false);',
      '  const panel = { open, setOpen };',
      '  return panel;',
      '}',
      'function usePrivate() {',
      '  const [title, setTitle] = useState("");',
      '  return { title, setTitle };',
      '}',
      'export function useOuter() {',
      '  return usePrivate();',
      '}',
    ].join('\n'),
  };
  assert.deepEqual(
    settersHandedOut(Object.keys(hooks), (path) => hooks[path]),
    ['src/features/x/hooks/usePanel.ts usePanel: setOpen', 'src/features/x/hooks/usePanel.ts useOuter: setTitle'],
  );
});

test(
  'the editors own the settings save, and neither takes its pending flag through a setter',
  { todo: 'red: the settings panel copies its pending flag into two editors (Stage 6)' },
  () => {
    const editor = 'src/features/layout-editor/garden/types/gardenEditor.ts';
    assert.deepEqual(rawSetterTypes(), { ...rawSetterFiles, [editor]: 1 });
    assert.deepEqual(
      settersHandedOut(),
      hooksWithSetters
        .filter((entry) => !entry.includes(' useInspectionPage: '))
        .map((entry) => entry.replace('useGardenEditor: setSettingsPending, ', 'useGardenEditor: ')),
    );
  },
);
