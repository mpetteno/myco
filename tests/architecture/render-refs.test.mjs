// A ref is not written while a component or hook renders: a render can be thrown away or
// run twice, and the write would stay. The lint rule `react/refs` checks reads and writes,
// but it says nothing about a component it cannot analyse, and three writes went unseen in
// one that way. This is the plain check behind it, for writes only: a statement that
// assigns `.current` sits in an effect, a handler or another nested function.
//
// It reads the layout the formatter guarantees: the lines above a statement, each one less
// indented than the last, are what the statement is inside.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const rendered = /^(?:export )?function (?:use[A-Z0-9]|[A-Z])\w*[(<]/;
const target = String.raw`[\w.]+\.current`;
const write = new RegExp(
  String.raw`^\s*(?:\} )?(?:else )?(?:if \(.*\) )?(?:(?:\+\+|--)${target}\b|${target}(?:\+\+|--|\s*(?:[-+*/%|&^]|\?\?|\|\||&&)?=(?!=)))`,
);
const block = /^\s*(?:\} )?(?:if|else|for|while|switch|try|catch|finally|do)\b|^\s*(?:case .*|default):$/;
const conditionStart = /^\s*(?:\} else )?(?:if|for|while|switch) \($/;

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

function indentOf(line) {
  return line.length - line.trimStart().length;
}

/** The nearest line above `from` that is indented less than `indent`, or -1. */
function enclosing(lines, from, indent) {
  for (let at = from - 1; at >= 0; at--) if (lines[at].trim() && indentOf(lines[at]) < indent) return at;
  return -1;
}

/** Whether the line that opens a group is a plain block (`if`, `for`, `try`…) and not a function. */
function opensBlock(lines, at) {
  if (block.test(lines[at])) return true;
  if (!/^\s*\) \{$/.test(lines[at])) return false;
  // `) {` closes a condition or a parameter list written over several lines: its first line says which.
  for (let above = at - 1; above >= 0; above--) {
    if (lines[above].trim() && indentOf(lines[above]) === indentOf(lines[at])) return conditionStart.test(lines[above]);
  }
  return false;
}

/** Whether line `at` runs while the component or hook it is in renders. */
function runsInRender(lines, at) {
  let line = at;
  for (;;) {
    const outer = enclosing(lines, line, indentOf(lines[line]));
    if (outer < 0) return false;
    if (indentOf(lines[outer]) === 0) {
      // The declaration itself, or the line that closes its parameters.
      let declaration = outer;
      while (declaration >= 0 && !/^(?:export )?(?:async )?function /.test(lines[declaration])) declaration--;
      return declaration >= 0 && rendered.test(lines[declaration]);
    }
    if (!opensBlock(lines, outer)) return false;
    line = outer;
  }
}

/** Every statement that assigns a ref while rendering, as `path:line`. */
export function renderRefWrites(
  files = sources(join(root, 'src')),
  read = (path) => readFileSync(join(root, path), 'utf8'),
) {
  return files.flatMap((path) => {
    const lines = read(path).split('\n');
    return lines.flatMap((line, at) =>
      indentOf(line) > 0 && write.test(line) && runsInRender(lines, at) ? [`${path}:${at + 1}`] : [],
    );
  });
}

test('no component or hook writes a ref while it renders', () => {
  assert.deepEqual(renderRefWrites(), []);
});

test('the check tells a render-time write from one in an effect or a handler', () => {
  const component = `export function Sample({
  value,
}: Props) {
  const latest = useRef(value);
  latest.current = value;
  if (value) latest.current = value;
  if (
    value &&
    other
  ) {
    count.current++;
  }
  useLayoutEffect(() => {
    latest.current = value;
  });
  function handle() {
    if (value) {
      latest.current = value;
    }
  }
  const later = useCallback(
    (
      next: number,
    ) => {
      latest.current = next;
    },
    [],
  );
  return <button onClick={handle}>{value === latest.current ? 1 : 2}</button>;
}

function helper(box: { current: number }) {
  box.current = 1;
}

export function useSample(value: number) {
  const seen = useRef(0);
  try {
    seen.current += value;
  } finally {
    --seen.current;
  }
  return seen;
}
`;
  assert.deepEqual(
    renderRefWrites(['Sample.tsx'], () => component),
    ['Sample.tsx:5', 'Sample.tsx:6', 'Sample.tsx:11', 'Sample.tsx:39', 'Sample.tsx:41'],
  );
});
