/*
 * A set of values is a list of string literals with its type derived from it:
 * `export const noteCategories = [...] as const`. This test names the other
 * ways of writing one, which the code does not use: an enum, a class that
 * only holds static members, and the literals written as a type. Literals are a
 * set when a type alias names them, when three or more stand in a type that is no
 * alias, and when two stand where another type or list writes the same two. What
 * is no set stays: the keys `Pick`, `Omit` and their kin name, the part of a set
 * `Extract` or `Exclude` takes, the keys of messages, the states of a result
 * written with what it holds, and two values one type alone writes. See
 * docs/code-style.md, "Values", and docs/localization.md, "A value names its
 * message through a table".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

import { parseSource, readSource, sourceFiles, walk } from '../support/source-tree.mjs';

const root = new URL('../../', import.meta.url).pathname;
const enumDeclaration = /^\s*(?:export\s+)?(?:declare\s+)?(?:const\s+)?enum\s+\w+/;
const staticMember = /^\s*(?:public\s+|private\s+|protected\s+)?static\s+(?:readonly\s+)?\w+/;

// The generic types whose literals are keys of another type, or a part of a set that has its name.
const keyTypes = new Set(['Pick', 'Omit', 'Extract', 'Exclude']);

// What stands between a union and the type that holds it without being that type.
const wrappers = new Set(['TSParenthesizedType', 'TSArrayType', 'TSTypeOperator', 'TSTypeAnnotation']);

// The members beside the literals that leave a union a set: another set by its name, or no value.
const setMembers = new Set(['TSTypeReference', 'TSUndefinedKeyword', 'TSNullKeyword']);

// A message is named `namespace.key`: a part of the messages' own keys, never a set of its own.
const messageKey = /^[A-Za-z]+\.[\w.]+$/;

const isText = (node) => node.type === 'TSLiteralType' && typeof node.literal.value === 'string';

const sameValues = (values) => [...new Set(values)].sort().join(' | ');

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

/** Enums and static class members in the given files, as `path:line what`. */
export function otherValueSets(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.flatMap((path) =>
    read(path)
      .split('\n')
      .flatMap((line, index) => [
        ...(enumDeclaration.test(line) ? [`${path}:${index + 1} declares an enum`] : []),
        ...(staticMember.test(line) ? [`${path}:${index + 1} declares a static member`] : []),
      ]),
  );
}

// Whether a union is the type argument of `Pick`, `Omit`, `Extract` or `Exclude`.
function namesKeys(holder, parents, text) {
  if (holder?.type !== 'TSTypeParameterInstantiation') return false;
  const generic = parents.get(holder);
  return generic?.type === 'TSTypeReference' && keyTypes.has(text.slice(generic.typeName.start, generic.typeName.end));
}

// Every writing of two or more string literals in a file: unions in types, and `as const` lists.
function writings(path, text) {
  const found = [];
  const parents = new WeakMap();
  const line = (node) => text.slice(0, node.start).split('\n').length;
  walk(parseSource(path, text), (node, parent) => {
    parents.set(node, parent);
    if (node.type === 'TSUnionType') {
      const values = node.types.filter(isText).map((member) => member.literal.value);
      if (values.length < 2 || values.every((value) => messageKey.test(value))) return;
      let holder = parent;
      while (wrappers.has(holder?.type)) holder = parents.get(holder);
      if (namesKeys(holder, parents, text)) return;
      // A result written with what it holds: its states are tags, not a set.
      if (!node.types.every((member) => isText(member) || setMembers.has(member.type))) return;
      const alias = holder?.type === 'TSTypeAliasDeclaration' && parent === holder;
      found.push({
        path,
        line: line(node),
        values,
        kind: alias ? 'alias' : 'inPlace',
        name: alias ? holder.id.name : '',
      });
    }
    const list = node.type === 'ArrayExpression' && parent?.type === 'TSAsExpression';
    if (list && node.elements.length >= 2 && node.elements.every((item) => typeof item?.value === 'string'))
      found.push({ path, line: line(node), values: node.elements.map((item) => item.value), kind: 'list', name: '' });
  });
  return found;
}

/** The sets of values written as literals in a type in the given files, as `path:line what`. */
export function setsWrittenAsTypes(files = sourceFiles(), read = readSource) {
  const all = files.flatMap((path) => writings(path, read(path)));
  const places = new Map();
  for (const writing of all) {
    const key = sameValues(writing.values);
    places.set(key, [...(places.get(key) ?? []), writing]);
  }
  return all.flatMap((writing) => {
    const { path, line, kind, name, values } = writing;
    const key = sameValues(values);
    const at = `${path}:${line}`;
    if (kind === 'alias') return [`${at} declares ${name} as literals: ${key}`];
    if (kind !== 'inPlace') return [];
    if (new Set(values).size >= 3) return [`${at} writes a set in place: ${key}`];
    const other = places.get(key).find((item) => item !== writing);
    return other ? [`${at} writes a set that ${other.path}:${other.line} also writes: ${key}`] : [];
  });
}

test('value sets are lists of literals, never enums or classes of static members', () => {
  assert.deepEqual(otherValueSets(), [], 'Write the set as an `as const` list and derive its type from the list.');
});

test('the check catches enums and static members', () => {
  const files = {
    'src/domain/x/kinds.ts': "export enum Kind {\n  Bed = 'bed',\n}\nexport const kinds = ['bed', 'area'] as const;",
    'src/domain/x/limits.ts': 'export class Limits {\n  static readonly MAX_AREAS = 12;\n}',
    'src/domain/x/model.ts': "const enumerated = kinds.map((kind) => kind);\nconst statically = 'static text';",
  };
  assert.deepEqual(
    otherValueSets(Object.keys(files), (path) => files[path]),
    ['src/domain/x/kinds.ts:1 declares an enum', 'src/domain/x/limits.ts:2 declares a static member'],
  );
});

test('a set of values is never written as literals in a type', () => {
  assert.deepEqual(
    setsWrittenAsTypes(),
    [],
    'Write the set as an `as const` list and derive its type from the list; use the type of a set that has one, ' +
      'and take a part of it with `Extract` or `Exclude`.',
  );
});

test('the check catches a set written as literals in a type, and leaves what is no set', () => {
  const files = {
    'src/domain/x/kinds.ts': [
      "const kinds = ['bed', 'area'] as const;",
      'export type Kind = (typeof kinds)[number];',
      "export type Shape = 'square' | 'round';",
      "export type Listed = Kind | 'frame' | 'path' | undefined;",
    ].join('\n'),
    'src/features/x/Row.tsx': [
      "type Props = { kind: 'bed' | 'area'; tone: 'quiet' | 'loud' | 'plain'; width?: 'full' | 'auto' };",
      "function move(how: 'push' | 'replace'): void {}",
      "const moved = (how?: 'replace' | 'push' | null) => how;",
    ].join('\n'),
    'src/features/x/left.ts': [
      "type Keys = Pick<Row, 'id' | 'name' | 'notes'> & Omit<Row, 'a' | 'b'>;",
      "type Part = Extract<Kind, 'bed' | 'area'> | Exclude<Tone, 'quiet' | 'loud' | 'plain'>;",
      "type Said = { text: 'notes.saved' | 'notes.removed' | 'notes.failed' };",
      "type Session = 'loading' | 'failed' | 'signed-out' | { readonly user: string };",
      "type Passing = { passing: false | 'own' | 'held' | 'over'; size: 'sm' | 'xl' };",
      "const plain = ['full', 'auto'];",
    ].join('\n'),
  };
  assert.deepEqual(
    setsWrittenAsTypes(Object.keys(files), (path) => files[path]),
    [
      'src/domain/x/kinds.ts:3 declares Shape as literals: round | square',
      'src/domain/x/kinds.ts:4 declares Listed as literals: frame | path',
      'src/features/x/Row.tsx:1 writes a set that src/domain/x/kinds.ts:1 also writes: area | bed',
      'src/features/x/Row.tsx:1 writes a set in place: loud | plain | quiet',
      'src/features/x/Row.tsx:2 writes a set that src/features/x/Row.tsx:3 also writes: push | replace',
      'src/features/x/Row.tsx:3 writes a set that src/features/x/Row.tsx:2 also writes: push | replace',
    ],
  );
});
