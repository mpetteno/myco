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
const rawButtons = [];

// The files that draw a `<details>` of their own.
const rawDisclosures = [];

// The files outside the kit with a status or alert role on a `<p>`.
const rawStatusLines = [];

// The files with an input, select or textarea whose class list sets 14 px text.
const smallFields = [];

// The files with a save guard written by hand: a `finally` that sets a pending flag back.
const handGuards = [];

// What a `finally` of a save guard does: it calls a state setter, clears a ref or reports the pending flag.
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
      if (name === 'p' && !path.startsWith(kit) && /\b(?:status|alert)\b/.test(written('role')))
        note('rawStatusLines', path);
      if (fieldElements.has(name) && /\btext-sm\b/.test(written('className'))) note('smallFields', path);
    });
  }
  return found;
}

const found = handMade();

const shorter = 'A file that no longer does is deleted from the list.';

test('only the listed files draw a button of their own', { todo: 'red: the list is not written yet (Stage 5)' }, () => {
  assert.deepEqual(
    found.rawButtons,
    rawButtons,
    `A button is the kit's Button or IconButton, which carry the size, the focus ring and the name. ${shorter}`,
  );
});

test(
  'only the listed files draw a disclosure of their own',
  { todo: 'red: the list is not written yet (Stage 5)' },
  () => {
    assert.deepEqual(
      found.rawDisclosures,
      rawDisclosures,
      `A part that opens and closes is the kit's Disclosure. ${shorter}`,
    );
  },
);

test(
  'only the listed files put a status or alert role on a paragraph of their own',
  { todo: 'red: the list is not written yet (Stage 5)' },
  () => {
    assert.deepEqual(
      found.rawStatusLines,
      rawStatusLines,
      `A line that says what happens is the kit's StatusText, with \`alert\` for what went wrong. ${shorter}`,
    );
  },
);

test('only the listed files give a field text of 14 px', { todo: 'red: the list is not written yet (Stage 5)' }, () => {
  assert.deepEqual(
    found.smallFields,
    smallFields,
    `A field is a kit field, or takes plainInput: under 16 px an iPhone zooms in on it. ${shorter}`,
  );
});

test('only the listed files write a save guard by hand', { todo: 'red: the list is not written yet (Stage 5)' }, () => {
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
