/*
 * Guards the shape of the database API. `public` is what PostgREST exposes, so
 * it holds only what the app calls; validators, helpers and trigger functions
 * live in `private`. Nothing is reachable without signing in.
 * See docs/database.md, "Schemas and privileges".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { after, before, test } from 'node:test';

import { PGlite } from '@electric-sql/pglite';

import { migratedDatabase } from '../support/database.mjs';

const root = new URL('../../', import.meta.url).pathname;
let db;

// What hosted Supabase grants on a new project before any migration runs: the API
// roles reach every table, function and sequence later created in public. The
// stand-in leaves this out, so the test applies it: the migrations must close it.
const hostedDefaults = `
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

before(async () => {
  db = await migratedDatabase({ platform: hostedDefaults });
});

after(() => db.close());
const column = async (sql) => (await db.query(sql)).rows.map((row) => row.name);

function files(directory, wanted) {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return files(path, wanted);
    return wanted.test(entry.name) ? [path] : [];
  });
}

// The only code that talks to the database: repositories and Edge Functions.
const callers = [...files('src', /Repository\.ts$/), ...files('supabase/functions', /\.ts$/)].map((path) => ({
  path: relative(root, join(root, path)),
  source: readFileSync(join(root, path), 'utf8'),
}));

test('every public function is called by a repository or an Edge Function', async () => {
  const functions = await column(`select p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1`);
  // A name is used when it is written as a string, or built from a prefix such as `remove_${kind}`.
  const prefixes = callers.flatMap(({ source }) => [...source.matchAll(/`([a-z_]+)\$\{/g)].map((match) => match[1]));
  const unused = functions.filter(
    (name) =>
      !callers.some(({ source }) => source.includes(`'${name}'`)) &&
      !prefixes.some((prefix) => name.startsWith(prefix)),
  );
  assert.deepEqual(unused, [], 'Move helpers to the private schema and drop functions nothing calls.');
});

test('every RPC and table the app names exists', async () => {
  const functions = new Set(
    await column(`select p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`),
  );
  const relations = new Set(
    await column(`select c.relname as name from pg_class c
    join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'v')`),
  );
  const missing = callers.flatMap(({ path, source }) => [
    ...[...source.matchAll(/\.rpc\(\s*'([a-z_]+)'/g)]
      .filter((match) => !functions.has(match[1]))
      .map((match) => `${path}: rpc ${match[1]}`),
    ...[...source.matchAll(/(?<!storage)\.from\(\s*'([a-z_]+)'/g)]
      .filter((match) => !relations.has(match[1]))
      .map((match) => `${path}: table ${match[1]}`),
  ]);
  assert.deepEqual(missing, []);
});

// The text of one call's arguments, from the opening parenthesis to its match.
function callArguments(source, start) {
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '(') depth += 1;
    if (source[index] === ')' && (depth -= 1) === 0) return source.slice(start + 1, index);
  }
  return '';
}

test('every RPC call names parameters the function has and passes the required ones', async () => {
  const declared = (
    await db.query(`select p.proname as name, coalesce(p.proargnames, '{}') as names,
      coalesce(p.proargmodes::text[], '{}') as modes, p.pronargs as inputs, p.pronargdefaults as defaults
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`)
  ).rows.map(({ name, names, modes, inputs, defaults }) => {
    const parameters = names.filter((_, index) => !modes.length || ['i', 'b', 'v'].includes(modes[index]));
    return { name, parameters, required: parameters.slice(0, inputs - defaults) };
  });
  const problems = [];
  for (const { path, source } of callers) {
    for (const match of source.matchAll(/\.rpc(?=\(\s*(?:'([a-z_]+)'|`([a-z_]+)\$\{))/g)) {
      const [literal, prefix] = [match[1], match[2]];
      const text = callArguments(source, match.index + match[0].length);
      const targets = declared.filter(({ name }) => (literal ? name === literal : name.startsWith(prefix)));
      const passed = [...text.matchAll(/(?<![\w.$])(p_[a-z0-9_]+)\s*(?=[:,}])/g)].map((item) => item[1]);
      // A call that passes a variable instead of an object cannot be read here.
      const readable = !/^[^,]+,\s*[A-Za-z_$][\w$.]*\s*$/.test(text);
      for (const { name, parameters, required } of targets) {
        for (const parameter of passed)
          if (!parameters.includes(parameter)) problems.push(`${path}: ${name} has no parameter ${parameter}`);
        if (readable)
          for (const parameter of required)
            if (!passed.includes(parameter)) problems.push(`${path}: ${name} needs ${parameter}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('nothing in public or private can be run or read without signing in', async () => {
  assert.deepEqual(
    await column(`select n.nspname || '.' || p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute') order by 1`),
    [],
  );
  assert.deepEqual(
    await column(`select distinct table_schema || '.' || table_name as name
    from information_schema.role_table_grants
    where grantee in ('anon', 'PUBLIC') and table_schema in ('public', 'private', 'myco_meta') order by 1`),
    [],
  );
});

test('the check catches a function and a table that hosted Supabase opens to visitors', async () => {
  const bare = new PGlite();
  try {
    await bare.exec(readFileSync(join(root, 'tests/support/supabase-stand-in.sql'), 'utf8'));
    await bare.exec(hostedDefaults);
    await bare.exec(
      'create table public.probe(id int); create function public.probe() returns int language sql as $$ select 1 $$;',
    );
    const reached = async (sql) => (await bare.query(sql)).rows.map((row) => row.name);
    assert.deepEqual(
      await reached(`select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`),
      ['probe'],
    );
    assert.deepEqual(
      await reached(`select distinct table_name as name from information_schema.role_table_grants
        where grantee = 'anon' and table_schema = 'public'`),
      ['probe'],
    );
  } finally {
    await bare.close();
  }
});

test('signed-in users reach private functions only through policies and constraints', async () => {
  // These three run under the caller's rights inside row and storage policies.
  assert.deepEqual(
    await column(`select p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute') order by 1`),
    ['can_upload_catalogue_photo', 'can_upload_note_photo', 'is_catalogue_admin'],
  );
});

test("every public table has row level security and every view runs with the reader's rights", async () => {
  assert.deepEqual(
    await column(`select c.relname as name from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity order by 1`),
    [],
  );
  assert.deepEqual(
    await column(`select c.relname as name from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and not coalesce(c.reloptions::text ~ 'security_invoker=(true|on)', false) order by 1`),
    [],
  );
});

test('every function pins an empty search path', async () => {
  assert.deepEqual(
    await column(`select n.nspname || '.' || p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and not coalesce(p.proconfig, '{}') && array['search_path=""', 'search_path='] order by 1`),
    [],
  );
});
