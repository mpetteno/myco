/*
 * The loader gives built code a stand-in for the Supabase client. It must find
 * the client by the file an import leads to, so a module keeps its stand-in
 * wherever it is moved and however it writes the import.
 */

import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { after, test } from 'node:test';

import { cleanupModules, loadModule, moduleDirectory } from '../support/loader.mjs';

after(cleanupModules);
const client = resolve('src/shared/supabase/client');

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
