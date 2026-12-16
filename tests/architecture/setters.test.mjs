/*
 * A hook does not hand out its setters, and no type carries one: the owner of a piece of
 * state offers actions named for what they do. Two things are read, file by file.
 *
 * - By type: a member or a parameter typed as React's setter, `Dispatch<SetStateAction<…>>`,
 *   written out or through an alias of it. The word matched is `SetStateAction`, never
 *   `Dispatch` alone, which is also the type of a reducer's `dispatch`, and never the name
 *   `set…`, which a named action may have.
 * - By hook: an exported hook that returns the setter of one of its own `useState` calls,
 *   under any name. This needs the syntax tree: text cannot say what a function returns.
 *
 * Both lists hold what breaks the rule today and may only shrink.
 * See docs/code-style.md, "React", and docs/follow-ups.md, "Stage 6. Rebuild".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseSource, readSource, sourceFiles, walk } from '../support/source-tree.mjs';

const isFunction = (node) => /^(?:ArrowFunctionExpression|Function(?:Expression|Declaration))$/.test(node?.type ?? '');
const rawSetter = /^Dispatch<\s*SetStateAction</;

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
      if (isFunction(node)) count += node.params.filter((parameter) => isRaw(parameter.typeAnnotation)).length;
    });
    if (count > 0) found[path] = count;
  }
  return found;
}

// The top-level functions of a file that are exported and named like a hook.
function exportedHooks(program) {
  return program.body.flatMap((statement) => {
    const declaration = statement.type === 'ExportNamedDeclaration' ? statement.declaration : undefined;
    const functions =
      declaration?.type === 'VariableDeclaration'
        ? declaration.declarations.map((declarator) => ({ name: declarator.id.name, node: declarator.init }))
        : [{ name: declaration?.id?.name, node: declaration }];
    return functions.filter(({ name, node }) => /^use[A-Z0-9]/.test(name ?? '') && isFunction(node));
  });
}

// The setters a hook returns: the second name of one of its own useState pairs, found in what it returns.
function returnedSetters(hook) {
  const setters = new Set();
  walk(hook.body, (node) => {
    const called = node.init?.callee?.property?.name ?? node.init?.callee?.name;
    const setter = node.type === 'VariableDeclarator' && node.id.type === 'ArrayPattern' && node.id.elements[1];
    if (setter?.type === 'Identifier' && called === 'useState') setters.add(setter.name);
  });
  const handed = [];
  const read = (value) => {
    if (value?.type === 'TSAsExpression' || value?.type === 'TSSatisfiesExpression') return read(value.expression);
    if (value?.type === 'Identifier' && setters.has(value.name)) handed.push(value.name);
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
    return exportedHooks(parseSource(path, text)).flatMap(({ name, node }) => {
      const handed = returnedSetters(node);
      return handed.length > 0 ? [`${path} ${name}: ${handed.join(', ')}`] : [];
    });
  });
}

// What breaks the rule today. A file that stops carrying a raw setter leaves the list, and
// a count only falls. Stage 6 rebuilds these screens and empties both lists.
const rawSetterFiles = {};

const hooksWithSetters = [];

test(
  'no type member and no parameter is typed as a raw setter',
  { todo: 'red: no raw setter in a type (Stage 5)' },
  () => {
    assert.deepEqual(
      rawSetterTypes(),
      rawSetterFiles,
      'Offer an action named for what it does instead of the setter. A file that is clean now is deleted from the list.',
    );
  },
);

test(
  'no exported hook hands out a setter of its own state',
  { todo: 'red: no hook hands out a setter (Stage 5)' },
  () => {
    assert.deepEqual(
      settersHandedOut(),
      hooksWithSetters,
      'Return an action named for what it does instead of the setter. A hook that is clean now is deleted from the list.',
    );
  },
);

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
