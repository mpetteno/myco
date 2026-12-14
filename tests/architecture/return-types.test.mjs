// An exported function or hook says what it returns, so its contract is read from its
// first line and a change to it shows in review. In logic files the linter checks this
// (`typescript/explicit-module-boundary-types` in .oxlintrc.json). Components are exempt,
// and the linter cannot tell a component from a hook, so this test covers the files that
// hold components: there, an exported function whose name starts with a small letter
// declares its return type.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const exported = /^export (?:async )?function ([a-z]\w*)|^export const ([a-z]\w*) = (?:async )?(?=[(<])/gm;
const closing = { '(': ')', '{': '}', '[': ']' };

function componentFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return componentFiles(path);
    return entry.name.endsWith('.tsx') ? [relative(root, path)] : [];
  });
}

/** The index just past the generic parameters that start at `start`, or `start` when there are none. */
function pastGenerics(text, start) {
  if (text[start] !== '<') return start;
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    if (text[index] === '<') depth++;
    else if (text[index] === '>' && text[index - 1] !== '=' && --depth === 0) return index + 1;
  }
  return text.length;
}

/** The index just past the bracket that closes the one at `start`. Brackets inside strings do not count. */
function pastBracket(text, start) {
  const open = [];
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (char === "'" || char === '"' || char === '`') {
      for (index++; index < text.length && text[index] !== char; index++) if (text[index] === '\\') index++;
    } else if (closing[char]) open.push(closing[char]);
    else if (char === open.at(-1) && open.pop() && !open.length) return index + 1;
  }
  return text.length;
}

/** Exported functions that are not components and do not say what they return, as `path:line name`. */
export function untypedReturns(
  files = componentFiles(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.flatMap((path) => {
    const text = read(path);
    return [...text.matchAll(exported)].flatMap((match) => {
      const afterParameters = pastBracket(text, pastGenerics(text, match.index + match[0].length));
      const next = text.slice(afterParameters).trimStart();
      // A function goes on with its body, an arrow function with its arrow; anything else is not a function.
      const untyped = match[1] ? next.startsWith('{') : next.startsWith('=>');
      const line = text.slice(0, match.index).split('\n').length;
      return untyped ? [`${path}:${line} ${match[1] ?? match[2]}`] : [];
    });
  });
}

test('an exported hook or helper in a component file declares its return type', () => {
  assert.deepEqual(untypedReturns(), [], 'Write the return type after the parameters: `): string {`.');
});

test('the check catches untyped hooks and helpers, and leaves components alone', () => {
  const files = {
    'src/shared/ui/FieldScope.tsx': [
      'export function FieldScope({ children }: { children: ReactNode }) {',
      '  return <Context value={useId()}>{children}</Context>;',
      '}',
      'export function useScopedId(name: string) {',
      '  return `${useContext(Context)}-${name}`;',
      '}',
      'export const useFieldPrefix = () => useContext(Context);',
      'export const fieldGap = (dense = false) * 2;',
    ].join('\n'),
    'src/features/notes/NoteList.tsx': [
      "export function noteTitle(note: Note, fallback = '(untitled)'): string {",
      '  return note.title || fallback;',
      '}',
      'export const useNotes = <T extends Note>(filter: (note: T) => boolean): T[] => useContext(Notes).filter(filter);',
      'export async function loadNotes({ gardenId }: { gardenId: string }) {',
      '  return fetchNotes(gardenId);',
      '}',
    ].join('\n'),
  };
  assert.deepEqual(
    untypedReturns(Object.keys(files), (path) => files[path]),
    [
      'src/shared/ui/FieldScope.tsx:4 useScopedId',
      'src/shared/ui/FieldScope.tsx:7 useFieldPrefix',
      'src/features/notes/NoteList.tsx:5 loadNotes',
    ],
  );
});
