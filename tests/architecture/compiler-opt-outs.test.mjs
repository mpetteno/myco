/*
 * The build stops on a function the React Compiler cannot compile, and no function is left out
 * of the compiler with `'use no memo'`: each is written in a shape the compiler takes. See
 * docs/code-style.md, "React".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readSource, sourceFiles } from '../support/source-tree.mjs';

// The directive alone on its line, or with a comment after it: it leaves the function out all the same.
const optOut = /^[ \t]*(['"])use no (?:memo|forget)\1;?[ \t]*(?:\/\/.*|\/\*.*\*\/[ \t]*)?$/;

/** The opt-out lines of the app, as `path:line`. */
export function compilerOptOuts(paths = sourceFiles(), read = readSource) {
  return paths.flatMap((path) =>
    read(path)
      .split('\n')
      .flatMap((line, index) => (optOut.test(line) ? [`${path}:${index + 1}`] : [])),
  );
}

test('no function is left out of the React Compiler', () => {
  assert.deepEqual(compilerOptOuts(), [], 'Write the function in a shape the compiler takes.');
});

test('the check finds an opt-out line, with a comment after it or without', () => {
  const files = {
    'src/features/notes/hooks/useNoteSave.ts': [
      'export function useNoteSave(): Save {',
      '  // The React Compiler cannot compile this: a `try` with `finally`.',
      "  'use no memo';",
      '  const [saving, setSaving] = useState(false);',
      '}',
      'export function useNoteLoad(): Load {',
      "  'use no memo'; // Later.",
      "  'use no memo' /* later */",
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
    [
      'src/features/notes/hooks/useNoteSave.ts:3',
      'src/features/notes/hooks/useNoteSave.ts:7',
      'src/features/notes/hooks/useNoteSave.ts:8',
      'src/features/notes/components/NoteList.tsx:2',
    ],
  );
});
