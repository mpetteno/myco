/*
 * The loader gives built code a stand-in for the Supabase client. It must find
 * the client by the file an import leads to, so a module keeps its stand-in
 * wherever it is moved and however it writes the import.
 *
 * The loader also compiles components with the React Compiler, as vite.config.ts does,
 * so a test runs the code the app ships. It keeps each compiled file, and reads it back
 * only while the file's text and the compiler are the same.
 *
 * The query library is left out of every built module, so the store of loaded data a
 * harness provides is of the same copy as the hooks that read it.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { after, test } from 'node:test';

import { build } from 'vite';

import { buildModule, cleanupModules, loadModule, moduleDirectory } from '../support/loader.mjs';

after(cleanupModules);
const client = resolve('src/shared/supabase/client');
const probe = 'tests/support/fixtures/CompilerProbe.tsx';

function entry(name, specifier) {
  const folder = join(moduleDirectory, name);
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'entry.ts');
  writeFileSync(file, `export { getSupabaseClient } from ${JSON.stringify(specifier(folder))};`);
  return file;
}

test('built code gets the stand-in for the Supabase client from any folder and any spelling of the import', async () => {
  const spellings = {
    relative: (folder) => relative(folder, client),
    'relative with extension': (folder) => `${relative(folder, client)}.ts`,
    'deeper folder': (folder) => relative(folder, client),
    absolute: () => client,
    alias: () => '@/shared/supabase/client',
  };
  globalThis.__mycoAuthClient = { fixture: true };
  for (const [index, [name, specifier]] of Object.entries(spellings).entries()) {
    const folder = name === 'deeper folder' ? 'a/b/c/d' : `case-${index}`;
    const built = await loadModule(entry(folder, specifier), `loader-${index}`);
    assert.equal(built.getSupabaseClient(), globalThis.__mycoAuthClient, name);
  }
});

test('a test can say where built code gets its Supabase client', async () => {
  globalThis.__loaderFixture = { own: true };
  const built = await loadModule(
    entry('own', (folder) => relative(folder, client)),
    'loader-own',
    { supabaseClient: 'globalThis.__loaderFixture' },
  );
  assert.equal(built.getSupabaseClient(), globalThis.__loaderFixture);
});

test('the loader compiles a component, into the code vite.config.ts makes of it', async () => {
  const external = ['react', 'react-dom', 'react/jsx-runtime'];
  const fromLoader = readFileSync(await buildModule(probe, 'compiler-probe', { external }), 'utf8');
  assert.match(fromLoader, /from "react\/compiler-runtime"/, 'The loader does not run the React Compiler.');
  const result = await build({
    configFile: resolve('vite.config.ts'),
    envFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      lib: { entry: probe, formats: ['es'] },
      rolldownOptions: { external: [...external, 'react/compiler-runtime'] },
    },
  });
  const fromConfig = (Array.isArray(result) ? result[0] : result).output.find((item) => item.type === 'chunk').code;
  assert.equal(fromLoader, fromConfig, 'The loader and vite.config.ts do not share one list of React plugins.');
});

test('a compiled file is read back while its text and the compiler are the same', async () => {
  const { cachedCompile } = await import('../support/compile-cache.mjs');
  const folder = join(moduleDirectory, 'compile-cache');
  let compiled = 0;
  const compiler = (versions) =>
    cachedCompile(
      { transform: { handler: (code) => Promise.resolve({ code: `${code} // compiled ${++compiled}`, map: null }) } },
      { folder, versions },
    );
  const { transform } = await compiler('compiler 1');
  const first = await transform.handler('const a = 1;', '/app/A.tsx');
  assert.deepEqual(first, { code: 'const a = 1; // compiled 1', map: null });
  assert.deepEqual(await transform.handler('const a = 1;', '/app/A.tsx'), first, 'the same text is read back');
  assert.equal(compiled, 1);
  await transform.handler('const a = 2;', '/app/A.tsx');
  assert.equal(compiled, 2, 'a changed file is compiled again');
  await transform.handler('const a = 1;', '/app/B.tsx');
  assert.equal(compiled, 3, 'the same text in another file is compiled for that file');
  const newer = await compiler('compiler 2');
  await newer.transform.handler('const a = 1;', '/app/A.tsx');
  assert.equal(compiled, 4, 'another version of the compiler compiles again');
});

test('a function the React Compiler cannot compile stops the build', async () => {
  await assert.rejects(
    buildModule('tests/support/fixtures/UncompiledProbe.tsx', 'uncompiled-probe', {
      external: ['react', 'react/jsx-runtime'],
    }),
    /finally/,
  );
});

test('the query library is left out of every built module, whatever the test lists', async () => {
  const folder = join(moduleDirectory, 'queries');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'entry.ts');
  writeFileSync(file, "export { useQuery } from '@tanstack/react-query';");
  for (const external of [undefined, ['react', 'react-dom', 'react/jsx-runtime']]) {
    const built = readFileSync(await buildModule(file, `queries-${external?.length ?? 0}`, { external }), 'utf8');
    assert.match(built, /from "@tanstack\/react-query"/, 'A built module carries its own copy of the query library.');
  }
});

test('the folder of a test file that ended without cleaning up goes with the next one, and a running one keeps its own', () => {
  const load = (then) => {
    const file = `import { moduleDirectory } from './tests/support/loader.mjs'; console.log(moduleDirectory); ${then}`;
    const { stdout } = spawnSync(process.execPath, ['--input-type=module', '--eval', file], { encoding: 'utf8' });
    assert.match(stdout, /myco-tests-/);
    return stdout.trim();
  };
  const abandoned = load('throw new Error();');
  load("import('./tests/support/loader.mjs').then((loader) => loader.cleanupModules());");
  assert.equal(existsSync(abandoned), false);
  assert.equal(existsSync(moduleDirectory), true);
});
