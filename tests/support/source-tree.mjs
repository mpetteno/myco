/*
 * The source files of the app, read and parsed, for the architecture tests that need
 * more than text patterns: what a hook returns, what a type holds. The parser is the
 * one that comes with Vite, so no test needs a package of its own.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { parseSync } from 'vite';

export const root = new URL('../../', import.meta.url).pathname;

/** The text of a file, by its path from the repository root. */
export const readSource = (path) => readFileSync(join(root, path), 'utf8');

/** The `.ts` and `.tsx` files under `directory`, declaration files left out, by their path from the root, sorted. */
export function sourceFiles(directory = 'src') {
  const walkFolder = (folder) =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) return walkFolder(path);
      return /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [relative(root, path)] : [];
    });
  return walkFolder(join(root, directory)).sort();
}

/** The syntax tree of `text`, read as the kind of file `path` names. A file that does not parse fails the test. */
export function parseSource(path, text) {
  const { program, errors } = parseSync(path, text);
  if (errors.length > 0) throw new Error(`${path} does not parse: ${errors[0].message}`);
  return program;
}

/** Calls `visit(node, parent)` for `node` and everything below it. A visit that returns false skips what lies below. */
export function walk(node, visit, parent = null) {
  if (!node || typeof node.type !== 'string') return;
  if (visit(node, parent) === false) return;
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) for (const child of value) walk(child, visit, node);
    else if (value && typeof value.type === 'string') walk(value, visit, node);
  }
}
