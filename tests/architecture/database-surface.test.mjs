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
import { functionRows } from '../support/fixtures/function-rows.mjs';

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

// A database function is called through the client's `.rpc(` or the app's `call(` helper
// (src/shared/supabase/database.ts).
const functionCall = String.raw`(?:\.rpc|(?<![\w.$])call)\(\s*`;

// The functions each such call may name: a literal, or every name of the table it
// indexes, as in `.rpc(deleteFunctions[kind], …)` with `const deleteFunctions = { … }`.
function rpcCalls(source) {
  return [...source.matchAll(new RegExp(`${functionCall}(?:'([a-z_]+)'|([A-Za-z_$][\\w$]*)\\[)`, 'g'))].map((match) => {
    const start = match.index + match[0].indexOf('(');
    if (match[1]) return { start, names: [match[1]] };
    const table = source.match(new RegExp(`^const ${match[2]}\\b[^=]*=\\s*\\{([^}]*)\\}`, 'm'));
    const names = table ? [...table[1].matchAll(/:\s*'([a-z_]+)'/g)].map((item) => item[1]) : [];
    return { start, names, table: match[2] };
  });
}

// A table is named by the client's `.from(` or the app's `saveRow(` helper.
const tableName = /(?:(?<!storage)\.from|(?<![\w.$])saveRow)\(\s*'([a-z_]+)'/g;

test('every public function is called by a repository or an Edge Function', async () => {
  const functions = await column(`select p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1`);
  // A name is used when it is written as a string; a name built from parts is not.
  const unused = functions.filter((name) => !callers.some(({ source }) => source.includes(`'${name}'`)));
  assert.deepEqual(unused, [], 'Move helpers to the private schema and drop functions nothing calls.');
});

// Functions and tables the callers name that the database does not have.
async function missingNames(database, sources) {
  const names = async (sql) => new Set((await database.query(sql)).rows.map((row) => row.name));
  const functions = await names(`select p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
  const relations = await names(`select c.relname as name from pg_class c
    join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'v')`);
  return sources.flatMap(({ path, source }) => [
    ...rpcCalls(source)
      .flatMap(({ names, table }) => (table && !names.length ? [`table ${table}`] : names))
      .filter((name) => !functions.has(name))
      .map((name) => `${path}: rpc ${name}`),
    ...[...source.matchAll(tableName)]
      .filter((match) => !relations.has(match[1]))
      .map((match) => `${path}: table ${match[1]}`),
  ]);
}

test('every RPC and table the app names exists', async () => {
  assert.deepEqual(await missingNames(db, callers), []);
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

// Parameters the callers pass that the function does not have, and required ones they leave out.
async function parameterProblems(database, sources) {
  const declared = (
    await database.query(`select p.proname as name, coalesce(p.proargnames, '{}') as names,
      coalesce(p.proargmodes::text[], '{}') as modes, p.pronargs as inputs, p.pronargdefaults as defaults
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`)
  ).rows.map(({ name, names, modes, inputs, defaults }) => {
    const parameters = names.filter((_, index) => !modes.length || ['i', 'b', 'v'].includes(modes[index]));
    return { name, parameters, required: parameters.slice(0, inputs - defaults) };
  });
  const problems = [];
  for (const { path, source } of sources) {
    for (const { start, names } of rpcCalls(source)) {
      const text = callArguments(source, start);
      const targets = declared.filter(({ name }) => names.includes(name));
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
  return problems;
}

test('every RPC call names parameters the function has and passes the required ones', async () => {
  assert.deepEqual(await parameterProblems(db, callers), []);
});

test('the parameter check catches a misspelt parameter and a missing one', async () => {
  const source = `
    await client.rpc('save_garden_name', { p_garden_id: id, p_expected_version: version, p_nam: name });
  `;
  assert.deepEqual(await parameterProblems(db, [{ path: 'src/probeRepository.ts', source }]), [
    'src/probeRepository.ts: save_garden_name has no parameter p_nam',
    'src/probeRepository.ts: save_garden_name needs p_name',
  ]);
});

test('a call through the call helper is checked like any other', async () => {
  const source = `
      const saved = await call('save_garden_name', { p_garden_id: id, p_expected_version: version, p_nam: name });
      const gone = await call('no_such_function');
    `;
  assert.deepEqual(await parameterProblems(db, [{ path: 'src/probeRepository.ts', source }]), [
    'src/probeRepository.ts: save_garden_name has no parameter p_nam',
    'src/probeRepository.ts: save_garden_name needs p_name',
  ]);
  assert.deepEqual(await missingNames(db, [{ path: 'src/probeRepository.ts', source }]), [
    'src/probeRepository.ts: rpc no_such_function',
  ]);
});

// The text of a string the source writes: a literal, a template whose parts are such
// strings, or a top-level constant holding one. Null when it is built any other way.
function stringText(source, expression) {
  const text = expression.trim();
  if (/^'[^']*'$/.test(text)) return text.slice(1, -1);
  if (/^`[^`]*`$/.test(text)) {
    let unknown = false;
    const value = text.slice(1, -1).replace(/\$\{([^}]*)\}/g, (_, part) => {
      const resolved = stringText(source, part);
      if (resolved === null) unknown = true;
      return resolved ?? '';
    });
    return unknown ? null : value;
  }
  if (/^[A-Za-z_$][\w$]*$/.test(text)) {
    const constant = source.match(new RegExp(`^\\s*const ${text.replace('$', '\\$')}\\s*=\\s*([^;]+);`, 'm'));
    return constant ? stringText(source, constant[1]) : null;
  }
  return null;
}

// The arguments of a call, split at the commas that are not inside brackets or quotes.
function argumentList(text) {
  const parts = [''];
  let depth = 0;
  let quote = null;
  for (const character of text) {
    if (quote) {
      if (character === quote) quote = null;
    } else if (`'"\``.includes(character)) quote = character;
    else if ('([{'.includes(character)) depth += 1;
    else if (')]}'.includes(character)) depth -= 1;
    else if (character === ',' && depth === 0) {
      parts.push('');
      continue;
    }
    parts[parts.length - 1] += character;
  }
  return parts;
}

// The column a select item or filter names: `alias:column::type`, `column->field` and
// `column!hint` all name `column`. Embedded tables such as `plants(name)` are skipped.
function columnOf(item) {
  const name = item.trim();
  if (!name || name === '*' || name.includes('(')) return null;
  return name
    .replace(/^[\w]+:/, '')
    .replace(/::\w+$/, '')
    .replace(/->.*$/, '')
    .replace(/!.*$/, '')
    .trim();
}

// Every column a query names through `.from('table')` and the calls chained to it.
function namedColumns(source) {
  const named = [];
  for (const match of source.matchAll(/(?<!storage)\.from\(\s*'([a-z_]+)'\s*\)/g)) {
    // The chain runs to the end of the statement or of the expression around it.
    let depth = 0;
    let end = match.index + match[0].length;
    for (; end < source.length; end += 1) {
      const character = source[end];
      if ('([{'.includes(character)) depth += 1;
      else if (')]}'.includes(character) && (depth -= 1) < 0) break;
      else if ((character === ';' || character === ',') && depth === 0) break;
    }
    const chain = source.slice(match.index + match[0].length, end);
    for (const call of chain.matchAll(/\.(select|eq|neq|gt|gte|lt|lte|in|is|like|ilike|contains|order)(?=\()/g)) {
      const [first] = argumentList(callArguments(chain, call.index + call[0].length));
      const text = stringText(source, first);
      if (text === null) continue;
      const items = call[1] === 'select' ? argumentList(text) : [text];
      for (const column of items.map(columnOf).filter(Boolean)) named.push({ table: match[1], column, call: call[1] });
    }
  }
  // `saveRow('table', columns, …)` selects its second argument.
  for (const match of source.matchAll(/(?<![\w.$])saveRow\(\s*'([a-z_]+)'\s*,/g)) {
    const [, columns = ''] = argumentList(callArguments(source, match.index + 'saveRow'.length));
    const text = stringText(source, columns);
    if (text === null) continue;
    for (const column of argumentList(text).map(columnOf).filter(Boolean))
      named.push({ table: match[1], column, call: 'select' });
  }
  return named;
}

// Columns the callers name that do not exist, or that the role they run as cannot read.
// Repositories run as a signed-in user, Edge Functions as the service role.
async function columnProblems(database, sources) {
  const readable = new Map(
    (
      await database.query(`select c.relname || '.' || a.attname as name,
        has_column_privilege('authenticated', c.oid, a.attname, 'select') as authenticated,
        has_column_privilege('service_role', c.oid, a.attname, 'select') as service_role
      from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'v') and a.attnum > 0 and not a.attisdropped`)
    ).rows.map((row) => [row.name, row]),
  );
  return sources.flatMap(({ path, source }) => {
    const role = path.startsWith('supabase/') ? 'service_role' : 'authenticated';
    return namedColumns(source).flatMap(({ table, column, call }) => {
      const found = readable.get(`${table}.${column}`);
      if (!found) return [`${path}: ${call} names ${table}.${column}, which does not exist`];
      return found[role] ? [] : [`${path}: ${call} names ${table}.${column}, which ${role} cannot read`];
    });
  });
}

test('every column a query names exists and can be read by the role that runs it', async () => {
  assert.deepEqual(await columnProblems(db, callers), []);
});

test('the column check catches a misspelt column and one the reader cannot read', async () => {
  const source = `
    const columns = 'id,garden_id';
    await client.from('garden_composter_readings').select(\`\${columns},actor_id\`).eq('garden', id).order('reading_order');
    await client.from('gardens').select('id, size:width_cm, colour').order('updated');
  `;
  assert.deepEqual(await columnProblems(db, [{ path: 'src/probeRepository.ts', source }]), [
    'src/probeRepository.ts: select names garden_composter_readings.actor_id, which authenticated cannot read',
    'src/probeRepository.ts: eq names garden_composter_readings.garden, which does not exist',
    'src/probeRepository.ts: select names gardens.colour, which does not exist',
    'src/probeRepository.ts: order names gardens.updated, which does not exist',
  ]);
});

test('the column check reads a row saved through saveRow', async () => {
  const source = `
    const columns = 'id,name,colour';
    const row = await saveRow('gardens', columns, { values, loaded }, texts);
    const other = await saveRow('no_such_table', 'id', { values });
  `;
  assert.deepEqual(await columnProblems(db, [{ path: 'src/probeRepository.ts', source }]), [
    'src/probeRepository.ts: select names gardens.colour, which does not exist',
    'src/probeRepository.ts: select names no_such_table.id, which does not exist',
  ]);
  assert.deepEqual(await missingNames(db, [{ path: 'src/probeRepository.ts', source }]), [
    'src/probeRepository.ts: table no_such_table',
  ]);
});

// The columns of each kind of row the called functions return: a table's row,
// keyed by the table, or the function's own columns, keyed by the function.
// Each column is [name, type, base type]: a shared column type such as
// `private.name_text` is sent as the type it is made from.
async function returnedRows(database, names) {
  const { rows } = await database.query(
    `select case when t.typrelid <> 0 then t.typname else p.proname end as kind,
      case when t.typrelid <> 0 then
        (select json_agg(json_build_array(a.attname, format_type(a.atttypid, a.atttypmod),
            format_type(case when at.typtype = 'd' then at.typbasetype else a.atttypid end, null)) order by a.attnum)
        from pg_attribute a join pg_type at on at.oid = a.atttypid
        where a.attrelid = t.typrelid and a.attnum > 0 and not a.attisdropped)
      else
        (select json_agg(json_build_array(arg.name, format_type(arg.type, null),
            format_type(case when at.typtype = 'd' then at.typbasetype else arg.type end, null)) order by arg.position)
        from unnest(p.proargnames, p.proallargtypes, p.proargmodes::text[])
          with ordinality as arg(name, type, mode, position) join pg_type at on at.oid = arg.type where arg.mode = 't')
      end as columns
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace join pg_type t on t.oid = p.prorettype
    where n.nspname = 'public' and p.proname = any($1)`,
    [names],
  );
  return new Map(rows.filter((row) => row.columns).map((row) => [row.kind, row.columns]));
}

// How PostgREST sends a value of each type: numbers and booleans as JSON, JSON as
// itself, everything else as text. The cast below checks the text.
const sentAs = (type) =>
  /^(smallint|integer|bigint|numeric|double precision|real)/.test(type)
    ? 'number'
    : type === 'boolean'
      ? 'boolean'
      : type === 'jsonb' || type === 'json'
        ? 'json'
        : 'string';

// Rows of the fixture that differ from what the functions return.
async function functionRowProblems(database, fixture, names) {
  const returned = await returnedRows(database, names);
  const problems = Object.keys(fixture)
    .filter((kind) => !returned.has(kind))
    .map((kind) => `${kind}: no called function returns this row`);
  for (const [kind, columns] of returned) {
    const row = fixture[kind];
    if (!row) {
      problems.push(`${kind}: no row in tests/support/fixtures/function-rows.mjs`);
      continue;
    }
    const names = columns.map(([name]) => name);
    for (const name of names.filter((name) => !Object.hasOwn(row, name))) problems.push(`${kind}: no ${name}`);
    for (const key of Object.keys(row).filter((key) => !names.includes(key)))
      problems.push(`${kind}: no column ${key}`);
    for (const [name, type, base] of columns) {
      const value = row[name];
      if (value === null || value === undefined) continue;
      const kindOfValue = Array.isArray(value) ? 'array' : typeof value;
      const expected = sentAs(base);
      const fits = expected === 'json' || (type.endsWith('[]') ? kindOfValue === 'array' : kindOfValue === expected);
      if (!fits) problems.push(`${kind}: ${name} is sent as ${type.endsWith('[]') ? 'an array' : `a ${expected}`}`);
    }
    const shape = columns.map(([name, type]) => `${name} ${type}`).join(', ');
    try {
      await database.query(`select * from jsonb_to_record($1::jsonb) as row(${shape})`, [row]);
    } catch (error) {
      problems.push(`${kind}: ${error.message}`);
    }
  }
  return problems.sort();
}

const calledFunctions = [
  ...new Set(
    callers.flatMap(({ source }) =>
      [...source.matchAll(new RegExp(`${functionCall}'([a-z_]+)'`, 'g'))].map((match) => match[1]),
    ),
  ),
];

test('the rows repository tests answer function calls with match what the functions return', async () => {
  assert.deepEqual(await functionRowProblems(db, functionRows, calledFunctions), []);
});

test('the function row check catches a renamed column, a wrong type and a missing row', async () => {
  const { title, ...rest } = functionRows.garden_drafts;
  const fixture = {
    garden_drafts: { ...rest, name: title, version: '1' },
    garden_notes: { ...functionRows.garden_notes, observed_on: 'soon' },
    garden_beds: {},
  };
  assert.deepEqual(
    await functionRowProblems(db, fixture, ['save_garden_draft', 'save_garden_note', 'list_garden_members']),
    [
      'garden_beds: no called function returns this row',
      'garden_drafts: no column name',
      'garden_drafts: no title',
      'garden_drafts: version is sent as a number',
      'garden_notes: invalid input syntax for type date: "soon"',
      'list_garden_members: no row in tests/support/fixtures/function-rows.mjs',
    ],
  );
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
  // Five run under the caller's rights inside row and storage policies; the limits run inside
  // the checks of the shared column types and of the formats, on rows signed-in users write directly.
  assert.deepEqual(
    await column(`select p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and has_function_privilege('authenticated', p.oid, 'execute') order by 1`),
    [
      'can_upload_catalogue_photo',
      'can_upload_import_photo',
      'can_upload_note_photo',
      'is_catalogue_admin',
      'max_safe_integer',
      'my_garden_ids',
      'valid_formats',
      'valid_name',
      'valid_notes',
      'valid_title',
    ],
  );
});

test("private functions run with raised rights only where the caller's own rights would not reach", async () => {
  // Policies run the photo checks, is_catalogue_admin and my_garden_ids under the caller's
  // rights, on tables the caller cannot read. check_mixture_total fires at commit, after the
  // function that wrote the mixture has returned. link_catalogue_photo, the touch triggers and
  // drop_unheld_care_replacements fire on catalogue tables that administrators write directly.
  // Every other helper runs inside a function that already has raised rights.
  assert.deepEqual(
    await column(`select p.proname as name from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' and p.prosecdef order by 1`),
    [
      'can_upload_catalogue_photo',
      'can_upload_import_photo',
      'can_upload_note_photo',
      'check_mixture_total',
      'drop_unheld_care_replacements',
      'is_catalogue_admin',
      'link_catalogue_photo',
      'my_garden_ids',
      'retire_note_photo',
      'touch_calendar_profile',
      'touch_guidance_owner',
      'touch_relationship_owners',
    ],
  );
});

test('every foreign key that deletes or clears garden rows has an index, except those to user accounts', async () => {
  // An index serves a foreign key when its leading columns are the key's; a partial
  // one only if it leaves out just the rows where the key is empty.
  assert.deepEqual(
    await column(`with keys as (
        select c.conrelid, c.conkey, c.conrelid::regclass::text as table_name,
          array(select a.attname::text from unnest(c.conkey) with ordinality k(n, i)
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.n order by k.i) as columns
        from pg_constraint c
        join pg_class t on t.oid = c.conrelid
        join pg_namespace n on n.oid = t.relnamespace
        where c.contype = 'f' and n.nspname = 'public' and c.confdeltype in ('c', 'n')
          and (t.relname = 'gardens' or t.relname like 'garden\\_%')
          and c.confrelid <> 'auth.users'::regclass)
      select table_name || '.' || array_to_string(columns, ',') as name from keys
      where not exists (
        select 1 from pg_index i
        where i.indrelid = keys.conrelid
          and (i.indkey::int2[])[0:cardinality(keys.conkey) - 1] = keys.conkey
          and (i.indpred is null or pg_get_expr(i.indpred, i.indrelid) = format('(%s IS NOT NULL)', columns[1])))
      order by 1`),
    [],
  );
});

test('every versioned table refuses a version below 1', async () => {
  assert.deepEqual(
    await column(`select c.relname as name from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attname = 'version' and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'r'
        and not exists (select 1 from pg_constraint k where k.conrelid = c.oid and k.contype = 'c'
          and pg_get_constraintdef(k.oid) = 'CHECK ((version > 0))')
      order by 1`),
    [],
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
