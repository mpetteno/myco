/*
 * A flag is named where it is passed. `saveComposters(composters, change, true)` cannot be read
 * without opening the function; `saveComposters(composters, change, { inBanner: true })` can. So a
 * call with several arguments does not pass a bare `true` or `false`: the function takes an
 * options object, or there are two functions with two names.
 *
 * Two calls stay as they are, because the function's own name says what is set:
 * a flag passed alone (`setOpen(true)`, `onPending(false)`), and the value of a setter
 * that also names its target (`onSetClosed(draft, true)`).
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const setter = /^(?:(?:set|onSet|change|onChange)[A-Z]\w*|on[A-Z]\w*Change)$/;
const opening = '([{';
const closing = ')]}';

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

// The index of the bracket that opens the group `index` is in, or -1.
function groupStart(text, index) {
  for (let depth = 0, at = index - 1; at >= 0; at--) {
    if (closing.includes(text[at])) depth++;
    else if (opening.includes(text[at]) && depth-- === 0) return at;
  }
  return -1;
}

// How many arguments the call that opens at `open` has, and where it closes.
function argumentsFrom(text, open) {
  let count = 1;
  for (let depth = 0, at = open + 1; at < text.length; at++) {
    if (opening.includes(text[at])) depth++;
    else if (closing.includes(text[at]) && depth-- === 0) return { count, close: at };
    else if (text[at] === ',' && depth === 0 && text.slice(at + 1).trimStart()[0] !== ')') count++;
  }
  return { count, close: text.length };
}

/** Calls that pass a bare flag among several arguments, as `path:line call`. */
export function bareFlags(files = sources(join(root, 'src')), read = (path) => readFileSync(join(root, path), 'utf8')) {
  return files.flatMap((path) => {
    const text = read(path);
    return [...text.matchAll(/(?<=[(,]\s*)(?:true|false)(?=\s*[,)])/g)].flatMap((match) => {
      const open = groupStart(text, match.index);
      const name = /([\w$]+)[?!]?\.?(?:<[^<>()]*>)?$/.exec(text.slice(0, open))?.[1];
      if (text[open] !== '(' || !name) return [];
      const { count, close } = argumentsFrom(text, open);
      const last = text.slice(match.index + match[0].length, close).trim() === '';
      if (count === 1 || (last && setter.test(name))) return [];
      const line = text.slice(0, match.index).split('\n').length;
      return [`${path}:${line} ${name}(… ${match[0]} …)`];
    });
  });
}

test('a call with several arguments names its flags', () => {
  assert.deepEqual(
    bareFlags(),
    [],
    'Pass the flag by name: an options object `{ flag: true }`, or two functions with two names.',
  );
});

test('the check catches bare flags, and leaves lone flags and setters alone', () => {
  const files = {
    'src/features/notes/components/GardenNotes.tsx': [
      'const [open, setOpen] = useState(false);',
      'void refresh(false, true);',
      'setOpen(true);',
      'onPending?.(false);',
      'onSetClosed(draft, true);',
      'const rows = load(gardenId, { archived: true });',
      'surface.addEventListener(',
      "  'mousedown',",
      '  press,',
      '  true,',
      ');',
    ].join('\n'),
    'src/domain/layout/bedAreaBoundaries.ts': [
      'add(true, area.xCm, area.yCm);',
      'const flags = [true, false];',
      'changeClosed(true, draft);',
      'const ready = check(first) && (second || true);',
    ].join('\n'),
  };
  assert.deepEqual(
    bareFlags(Object.keys(files), (path) => files[path]),
    [
      'src/features/notes/components/GardenNotes.tsx:2 refresh(… false …)',
      'src/features/notes/components/GardenNotes.tsx:2 refresh(… true …)',
      'src/features/notes/components/GardenNotes.tsx:10 addEventListener(… true …)',
      'src/domain/layout/bedAreaBoundaries.ts:1 add(… true …)',
      'src/domain/layout/bedAreaBoundaries.ts:3 changeClosed(… true …)',
    ],
  );
});
