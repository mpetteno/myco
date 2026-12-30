/*
 * The kit (src/shared/ui) and useSave are the one way to draw a button, a part that opens and
 * closes, a status or alert line and a field, and to run a save. A file that draws a button, a
 * disclosure or a status line of its own is a named exception here, with its reason: its look
 * was agreed, and it leaves the list when it draws none any more. No field writes small text and
 * no file its own save guard. See docs/code-style.md, "React".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSource, readSource, sourceFiles, walk } from '../support/source-tree.mjs';

const kit = 'src/shared/ui/';

// The files outside the kit that keep a `<button>` of their own, each with its reason.
const ownButtons = {
  'src/features/actual-state/components/AgendaEntry.tsx':
    'A row of the agenda: the whole line of an activity is the button, with its title and status at its ends.',
  'src/features/actual-state/components/CalendarAgenda.tsx':
    'The square Filters button of the calendar panel, the size of the buttons beside it.',
  'src/features/actual-state/components/CalendarPanelActions.tsx':
    'The square buttons of the calendar panel: an icon each, smaller than a kit button.',
  'src/features/actual-state/components/RecordedAreaAside.tsx':
    'The title of the area details, which opens and closes them: text with no box, in a narrow bar.',
  'src/features/calendar/components/MonthDay.tsx':
    'A day of a month grid: a cell with its number, its marks and its colours.',
  'src/features/calendar/components/MonthHeader.tsx':
    'The arrows beside the name of a month: small squares at the ends of the header.',
  'src/features/calendar/components/WorkAgenda.tsx':
    'Whole month, beside the agenda’s title: small underlined text that says it is on.',
  'src/features/canvas/components/CanvasControl.tsx':
    'A tool of a drawing: a square with an icon, a label beside it on hover and a held state.',
  'src/features/catalogue/localization/components/CatalogueLanguageButton.tsx':
    'The languages of a field: a small mark inside the field’s label.',
  'src/features/catalogue/seasonal-guidance/components/CalendarOwnerCard.tsx':
    'The name of a calendar’s owner as a green link inside a sentence.',
  'src/features/garden-workspace/components/header/WorkspaceDraftButtons.tsx':
    'The workspace header’s buttons: lower than a kit button, to fit the header’s one row.',
  'src/features/garden-workspace/components/header/WorkspaceNotesButton.tsx':
    'The workspace header’s Notes: lower than a kit button, to fit the header’s one row.',
  'src/features/garden-workspace/components/header/WorkspacePlanButton.tsx':
    'The workspace header’s Plan: lower than a kit button, to fit the header’s one row.',
  'src/features/garden-workspace/components/header/WorkspaceTitle.tsx':
    'The garden’s title, which opens the list of gardens: a heading’s text with an arrow.',
  'src/features/garden-workspace/components/header/WorkspaceViewToggle.tsx':
    'Layout and Seedbed in the header: two small words, one of them pressed.',
  'src/features/garden-workspace/components/phone/PhoneActivityList.tsx':
    'An activity of the phone’s lists: a card with a title, a place and a status, pressed as a whole.',
  'src/features/garden-workspace/components/phone/PhoneTabBar.tsx':
    'A tab at the bottom of the phone: a word in a bar, green when it is the open page.',
  'src/features/layout-editor/bed/components/BedPageNotices.tsx':
    'Dismiss and Retry inside a notice over the drawing: underlined text in the notice’s colour.',
  'src/features/planning/components/cards/SowingDateCard.tsx':
    'A sowing date of a card: a bordered choice with two lines, green when chosen.',
  'src/features/planning/components/timing/DateChoice.tsx': 'Clear date, beside a chosen date: small underlined text.',
  'src/features/planning/components/work/ActivityWorkFields.tsx':
    'Generate, and the cross that removes an item: small controls inside the list of work.',
  'src/features/planning/components/work/PositionPoint.tsx':
    'A plant’s position on the picker: a round spot placed on the drawing of the area.',
  'src/shared/navigation/WorkspaceMenu.tsx':
    'The menu button: dots or a word by the width, tied to the menu it opens, with a ref the menu returns focus to.',
  'src/shared/theme/ThemeToggle.tsx':
    'The theme chip: a round chip with its own border and fill, drawn before a garden is open.',
};

// The files that keep a `<details>` of their own, each with its reason.
const ownDisclosures = {
  'src/features/planning/components/DraftActivityGroups.tsx':
    'A bed’s group of the planner: its line is a heading with the progress, coloured by what is planned.',
};

// The files outside the kit that keep a status or alert role on an element of their own, each with its reason.
const ownStatusLines = {
  'src/features/calendar/components/CalendarSync.tsx':
    'A failure with its Reload button: the alert is the group of both.',
  'src/features/garden-workspace/components/WorkspaceError.tsx':
    'The red bar under the workspace header, with its Dismiss.',
  'src/features/garden-workspace/components/phone/PhoneNoteSaved.tsx': 'Note saved: a green line, as a success is.',
  'src/features/gardens/components/GardenSaveFeedback.tsx':
    'The red bar of a failed save, with the buttons that settle it.',
  'src/features/layout-editor/bed/components/BedEditorHeader.tsx':
    'The failed save beside the bed’s size: small red text inside the header’s line.',
  'src/features/layout-editor/bed/components/BedPageNotices.tsx':
    'The notices over the bed’s drawing: a card with Dismiss, and the red bar of problems.',
  'src/features/layout-editor/bed/components/inspector/BedSummary.tsx':
    'The plants and rows of the bed: a line of the summary, said again when the count changes.',
  'src/features/layout-editor/garden/components/GardenEditorCanvas.tsx':
    'The notice of a refused resize over the garden’s drawing: an amber card.',
  'src/features/planning/components/cards/TransplantDaySowing.tsx': 'A sowing outside its window: an amber warning.',
  'src/features/planning/components/timing/ActivityDateAdvice.tsx': 'A date outside the advice: an amber warning.',
  'src/features/planning/components/work/GreenManureCutAdvice.tsx': 'A cut outside its window: an amber warning.',
  'src/features/planning/components/work/TransplantPositionPicker.tsx':
    'The count of chosen positions: a part of the title’s row, a status only while positions can be chosen.',
};

// What a `finally` of a save guard does, as a statement or a promise's `.finally()`: it calls a
// state setter, clears a ref or reports the pending flag.
const setsFlagBack = /\bset[A-Z]\w*\(|\.current = |[pP]ending\w*\(/;

const fieldElements = new Set(['input', 'select', 'textarea']);

const noExceptions = { buttons: {}, disclosures: {}, statusLines: {} };

const allExceptions = { buttons: ownButtons, disclosures: ownDisclosures, statusLines: ownStatusLines };

/**
 * The files that do by hand what the kit and useSave do, by kind, each file once and in order.
 * A file named in `exceptions` may draw that kind of its own.
 */
export function handMade(paths = sourceFiles(), read = readSource, exceptions = allExceptions) {
  const { buttons, disclosures, statusLines } = { ...noExceptions, ...exceptions };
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
      if (name === 'button' && !path.startsWith(kit) && !(path in buttons)) note('rawButtons', path);
      if (name === 'details' && path !== `${kit}Disclosure.tsx` && !(path in disclosures)) note('rawDisclosures', path);
      const intrinsic = /^[a-z]/.test(name);
      if (intrinsic && !path.startsWith(kit) && !(path in statusLines) && /\b(?:status|alert)\b/.test(written('role')))
        note('rawStatusLines', path);
      if (fieldElements.has(name) && /\btext-sm\b/.test(written('className'))) note('smallFields', path);
    });
  }
  return found;
}

const found = handMade();

const agreed = 'A look of its own is agreed first, and then named among the exceptions with its reason.';

test('only the named exceptions draw a button of their own', () => {
  assert.deepEqual(
    found.rawButtons,
    [],
    `A button is the kit's Button (a link is its link look), IconButton or ListRow, which carry the size, the focus ring and the name. ${agreed}`,
  );
});

test('only the named exceptions draw a disclosure of their own', () => {
  assert.deepEqual(found.rawDisclosures, [], `A part that opens and closes is the kit's Disclosure. ${agreed}`);
});

test('only the named exceptions put a status or alert role on an element of their own', () => {
  assert.deepEqual(
    found.rawStatusLines,
    [],
    `A line that says what happens is the kit's StatusText, with \`alert\` for what went wrong. ${agreed}`,
  );
});

test('no line of text leaves the page while it is empty', () => {
  const lines = sourceFiles().filter((path) => readSource(path).includes('empty:hidden'));
  assert.deepEqual(
    lines,
    [],
    'A screen reader hears a text only when its line was in the page before it: `empty:sr-only` keeps an empty line there, taking no room.',
  );
});

test('no input, select or textarea writes text of 14 px', () => {
  assert.deepEqual(
    found.smallFields,
    [],
    'A field is a kit field, or takes plainInput or fieldBox: under 16 px an iPhone zooms in on it.',
  );
});

test('no file writes a save guard by hand', () => {
  // A `finally`, or a promise's `.finally()`, that sets a pending flag back.
  assert.deepEqual(
    found.handGuards,
    [],
    'A save runs through useSave (src/shared/hooks/useSave.ts): one run at a time, the failure held.',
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

test('a named exception keeps its own button, and a file that is not named is still caught', () => {
  const files = {
    'src/shared/navigation/WorkspaceMenu.tsx': 'export function WorkspaceMenu() {\n  return <button />;\n}',
    'src/shared/navigation/WorkspaceTabs.tsx': 'export function WorkspaceTabs() {\n  return <button />;\n}',
  };
  const exceptions = { buttons: { 'src/shared/navigation/WorkspaceMenu.tsx': 'The menu button.' } };
  const { rawButtons: buttons } = handMade(Object.keys(files), (path) => files[path], exceptions);
  assert.deepEqual(buttons, ['src/shared/navigation/WorkspaceTabs.tsx']);
});

// The files named as exceptions, by the kind of control each keeps its own of.
const namedExceptions = { rawButtons: ownButtons, rawDisclosures: ownDisclosures, rawStatusLines: ownStatusLines };

test('every named exception says why', () => {
  for (const named of Object.values(namedExceptions)) {
    for (const [path, reason] of Object.entries(named)) {
      assert.ok(reason.length > 20, `${path} says why it keeps its own`);
    }
  }
});

test('every named exception still draws what it is named for', () => {
  for (const [kind, named] of Object.entries(namedExceptions)) {
    for (const path of Object.keys(named)) {
      assert.deepEqual(
        handMade([path], readSource, {})[kind],
        [path],
        `${path} draws none of its own any more: take it off the exceptions`,
      );
    }
  }
});
