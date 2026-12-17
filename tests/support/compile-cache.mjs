/*
 * Keeps what the React Compiler made of each source file, so the test files, which each build
 * the app for themselves, compile a file once between them and not once each. A kept file is
 * read back only for the same text, at the same path, compiled by the same versions with the
 * same settings: the key holds all of them, so a build cannot get an out-of-date file. The
 * entries live in node_modules/.cache and go with it on a clean install. `vite build` and the
 * dev server never come here.
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const compilerPackages = [
  '@babel/core',
  'babel-plugin-react-compiler',
  '@rolldown/plugin-babel',
  '@vitejs/plugin-react',
];

/** What decides the compiled code besides the file: the installed versions and the compiler's settings. */
export function compilerVersions() {
  const versions = compilerPackages.map(
    (name) => `${name} ${JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')).version}`,
  );
  return [...versions, readFileSync('config/vite/react.ts', 'utf8')].join('\n');
}

/**
 * Makes the plugin that `pending` resolves to keep its results in `folder`. The plugin object is
 * changed, not copied: the Babel plugin sets its file filter on that object after it is made.
 */
export async function cachedCompile(
  pending,
  { folder = 'node_modules/.cache/myco-react-compiler', versions = compilerVersions() } = {},
) {
  const plugin = await pending;
  const compile = plugin.transform.handler;
  mkdirSync(folder, { recursive: true });
  plugin.transform.handler = async function (code, id, ...rest) {
    const key = createHash('sha1').update([versions, id, code].join('\0')).digest('hex');
    const file = join(folder, `${key}.json`);
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      const result = (await compile.call(this, code, id, ...rest)) ?? null;
      // Written under another name first: test files run side by side and may keep the same file at once.
      const partial = `${file}.${process.pid}.tmp`;
      writeFileSync(partial, JSON.stringify(result));
      renameSync(partial, file);
      return result;
    }
  };
  return plugin;
}
