// Domain data is read-only: a garden, a plan or a catalogue entry is changed by building
// a new one, so a screen, the undo history and a pending save can hold the same value
// safely. In `src/domain` every field of an exported type is `readonly` and every list is
// a `readonly` array. The compiler then refuses a write anywhere in the app.
//
// A function that builds a value step by step holds it as `Mutable<…>`
// (src/shared/types/mutable.ts). A type that is not exported is a module's own working
// type and is not checked.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const declaration = /^export type ([A-Za-z_$][\w$]*)(?:<[^=]*>)? =/gm;
const property = /^(?:[A-Za-z_$][\w$]*|'[^']*'|"[^"]*"|\[[^\]]+\])\??:/;
const opening = { ')': '(', '}': '{', ']': '[', '>': '<' };

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.name.endsWith('.ts') ? [relative(root, path)] : [];
  });
}

/** The index just past a string or comment that starts at `index`, or `index` when none starts there. */
function pastQuiet(text, index) {
  const char = text[index];
  if (char === '/' && text[index + 1] === '/') return text.indexOf('\n', index);
  if (char === '/' && text[index + 1] === '*') return text.indexOf('*/', index) + 2;
  if (char !== "'" && char !== '"' && char !== '`') return index;
  let end = index + 1;
  while (end < text.length && text[end] !== char) end += text[end] === '\\' ? 2 : 1;
  return end + 1;
}

/** The text of a type declaration, from after its `=` to the `;` that ends it. */
function bodyFrom(text, start) {
  let depth = 0;
  for (let index = start; index < text.length; index++) {
    const next = pastQuiet(text, index);
    if (next > index) index = next - 1;
    else if ('{[('.includes(text[index])) depth++;
    else if ('}])'.includes(text[index])) depth--;
    else if (text[index] === ';' && depth === 0) return text.slice(start, index);
  }
  return text.slice(start);
}

/** The fields of the object types in `body` that are not `readonly`. */
function writableFields(body) {
  const fields = [];
  const braces = []; // true for `{`, false for `(` and `[`
  let atMember = false;
  for (let index = 0; index < body.length; index++) {
    const char = body[index];
    if (atMember && !/\s/.test(char)) {
      const rest = body.slice(index);
      if (!rest.startsWith('/') && !rest.startsWith('readonly ')) {
        const name = property.exec(rest)?.[0];
        if (name) fields.push(name.replace(/\??:$/, ''));
      }
      if (!rest.startsWith('/')) atMember = false;
    }
    const next = pastQuiet(body, index);
    if (next > index) index = next - 1;
    else if (char === '{') {
      braces.push(true);
      atMember = true;
    } else if (char === '(' || char === '[') braces.push(false);
    else if (char === '}' || char === ')' || char === ']') braces.pop();
    else if (char === ';' && braces.at(-1)) atMember = true;
  }
  return fields;
}

/** Where the element type of the list whose `[]` is at `at` starts. */
function elementStart(text, at) {
  let index = at - 1;
  const last = text[index];
  if (opening[last]) {
    for (let depth = 0; index >= 0; index--) {
      if (text[index] === last) depth++;
      else if (text[index] === opening[last] && --depth === 0) break;
    }
    // `T[][]` and `T['key'][]` go on to what the inner brackets follow.
    if (last === ']') return elementStart(text, index);
    if (last !== '>') return index;
    index--;
  }
  while (index >= 0 && /[\w$.]/.test(text[index])) index--;
  return index + 1;
}

/** Whether `body` holds a list type that is not `readonly`. */
function hasWritableList(body) {
  for (let at = 1; at < body.length - 1; at++) {
    const next = pastQuiet(body, at);
    if (next > at) at = next - 1;
    else if (body[at] === '[' && body[at + 1] === ']' && /[\w)}>\]']/.test(body[at - 1])) {
      if (!body.slice(0, elementStart(body, at)).endsWith('readonly ')) return true;
    }
  }
  return false;
}

/** Exported types with a field or a list that can be written to, as `path:line Type what`. */
export function writableTypes(
  files = sources(join(root, 'src/domain')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.flatMap((path) => {
    const text = read(path);
    return [...text.matchAll(declaration)].flatMap((match) => {
      const body = bodyFrom(text, match.index + match[0].length);
      const where = `${path}:${text.slice(0, match.index).split('\n').length} ${match[1]}`;
      return [
        ...writableFields(body).map((field) => `${where} has the writable field ${field}`),
        ...(hasWritableList(body) ? [`${where} has a writable list`] : []),
      ];
    });
  });
}

test('an exported domain type has read-only fields and read-only lists', () => {
  assert.deepEqual(
    writableTypes(),
    [],
    'Write `readonly name: Type` and `readonly Type[]`. To fill a value in step by step, hold it as Mutable<Type>.',
  );
});

test('the check catches writable fields and lists, and leaves working types alone', () => {
  const files = {
    'src/domain/layout/bed.ts': [
      'export type BedBounds = { readonly xCm: number; readonly yCm: number };',
      'export type Bed = BedBounds & {',
      '  readonly id: string;',
      '  /** Shown on the plan. */',
      '  name: string;',
      "  readonly kind: 'raised' | 'ground';",
      '  readonly areas: PlanArea[];',
      '};',
      'type Checked = { areas: PlanArea[]; ids: Set<string> };',
    ].join('\n'),
    'src/domain/catalogue/catalogue.ts': [
      'export type Row = { readonly id: string; readonly [key: string]: unknown };',
      'export type Catalogue = {',
      '  readonly plants: readonly PlantType[];',
      '  readonly rules: readonly (CompanionRule & { notes?: string })[];',
      '  readonly lookup: (ids: readonly string[]) => readonly PlantType[];',
      '};',
      "export type Season = 'now' | 'outside';",
      'export type Pair = readonly [number, number];',
    ].join('\n'),
  };
  assert.deepEqual(
    writableTypes(Object.keys(files), (path) => files[path]),
    [
      'src/domain/layout/bed.ts:2 Bed has the writable field name',
      'src/domain/layout/bed.ts:2 Bed has a writable list',
      'src/domain/catalogue/catalogue.ts:2 Catalogue has the writable field notes',
    ],
  );
});
