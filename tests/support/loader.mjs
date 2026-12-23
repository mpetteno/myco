/*
 * Builds a piece of the app with Vite and imports the result, so a test runs the
 * TypeScript sources the way the browser bundle does: with the React plugins of
 * vite.config.ts, the React Compiler among them. Every test that needs app code
 * starts here: there is one build, and one place that decides what stands in for
 * the Supabase client.
 */

import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { build } from 'vite';

import { reactPlugins } from '../../config/vite/react.ts';
import { cachedCompile } from './compile-cache.mjs';

// Inside node_modules, so a built module finds the packages it leaves out of its bundle.
const modulesRoot = resolve('node_modules/.tmp');

mkdirSync(modulesRoot, { recursive: true });
removeAbandoned();

/** Holds the built modules and the stand-ins a test writes for them. `cleanupModules` removes it. */
export const moduleDirectory = mkdtempSync(join(modulesRoot, `myco-tests-${process.pid}-`));

// The app reaches Supabase through one file. A built module never gets that file:
// it gets a stand-in that hands out whatever `client` evaluates to when asked. When that
// is nothing, it hands out a client whose every call is noted in
// `globalThis.__mycoUnstubbedCalls` and throws "no stand-in for this call", so a
// repository a test forgot to replace fails loudly (tests/support/ui/dom.mjs checks).
const supabaseClientFile = resolve('src/shared/supabase/client');

const missingClient = `new Proxy({}, { get: (_, call) => (...args) => {
  const name = [String(call), typeof args[0] === 'string' ? args[0] : ''].filter(Boolean).join(' ');
  (globalThis.__mycoUnstubbedCalls ??= []).push(name);
  throw new Error('No stand-in for this call: ' + name);
} })`;

function standInForSupabase(name, client) {
  const standIn = join(moduleDirectory, `supabase-client-${name}.mjs`);
  writeFileSync(standIn, `export const getSupabaseClient = () => (${client}) ?? ${missingClient};`);
  return {
    name: 'supabase-client-stand-in',
    enforce: 'pre',
    // Matches the file an import leads to, however the import is written.
    resolveId(source, importer) {
      if (!importer || !(source.startsWith('.') || isAbsolute(source))) return undefined;
      const target = resolve(dirname(importer), source).replace(/\.ts$/, '');
      return target === supabaseClientFile ? standIn : undefined;
    },
  };
}

/**
 * Builds `entry` and returns the path of the built file. `name` names that file, so it is
 * unique within a test file.
 * - `external`: packages left out of the bundle, so the test and the built code share one copy
 *   (React, when the test renders). The runtime of the React Compiler is left out with React.
 *   Bundled, it would look for a React of its own. The query library is always left out: the
 *   store of loaded data a harness provides must be of the copy the built hooks read.
 * - `plugins`: Vite plugins of the test, usually to swap modules for stand-ins.
 * - `supabaseClient`: the expression the built code gets its Supabase client from. By default
 *   the client the test put in `globalThis.__mycoAuthClient`.
 */
export async function buildModule(
  entry,
  name,
  { external = [], plugins = [], supabaseClient = 'globalThis.__mycoAuthClient' } = {},
) {
  const result = await build({
    configFile: false,
    envFile: false,
    logLevel: 'silent',
    plugins: [...plugins, standInForSupabase(name, supabaseClient), ...reactPlugins(cachedCompile)],
    // The alias of vite.config.ts: `@/` is `src/`.
    resolve: { alias: { '@': resolve('src') } },
    build: {
      write: false,
      minify: false,
      lib: { entry, formats: ['es'] },
      rolldownOptions: { external: leftOut(external) },
    },
  });
  const output = (Array.isArray(result) ? result[0] : result).output;
  const file = join(moduleDirectory, `${name}.mjs`);
  writeFileSync(file, output.find((item) => item.type === 'chunk').code);
  return file;
}

const leftOut = (external) => [
  ...external,
  ...(external.includes('react') ? ['react/compiler-runtime'] : []),
  '@tanstack/react-query',
];

/** Builds `entry` and imports it. Takes what `buildModule` takes. */
export async function loadModule(entry, name, options) {
  return import(pathToFileURL(await buildModule(entry, name, options)).href);
}

// Removes the folders of test files that ended without `cleanupModules`: one that failed before
// its first test, or was stopped. Node gives such a file no last word, so the next one does it.
function removeAbandoned() {
  for (const name of readdirSync(modulesRoot)) {
    const owner = /^myco-tests-(\d+)-/.exec(name)?.[1];
    if (owner && !isRunning(Number(owner))) rmSync(join(modulesRoot, name), { recursive: true, force: true });
  }
}

// Signal 0 reaches nobody: it only asks whether the process is there.
function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (problem) {
    return problem.code === 'EPERM';
  }
}

export function cleanupModules() {
  rmSync(moduleDirectory, { recursive: true, force: true });
}
