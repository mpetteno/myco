/*
 * The database refuses a request with a code and the app shows a message for it.
 * The codes are named once, in src/shared/supabase/errorCodes.ts, and each
 * repository maps the names to messages in one table. An Edge Function cannot
 * import from src, so one that needs codes names them in its own errorCodes.ts,
 * under the same names. This test reads db/migrations, src and supabase/functions
 * and names what breaks that: a custom code (P4xxx) the database raises without
 * a name or a message, a name no migration raises, a function's name that src
 * does not give that code, and a code written as a literal anywhere else.
 * Every name also has a kind (offline, denied, gone, conflict, invalid, refused
 * or unknown) in the same file, so a failure can be told apart without its text.
 * See docs/database.md, "Error codes".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const namesFile = 'src/shared/supabase/errorCodes.ts';
const functionNamesFile = /^supabase\/functions\/[^/]+\/errorCodes\.ts$/;
const raisedCode = /errcode\s*=\s*'(P4\d{3})'/gi;
const namedCode = /^\s+(\w+): '([^']+)',/gm;
const literalCode = /'(?:P\d{4}|\d{2}[0-9A-Z]{3})'/g;

function files(directory, pattern) {
  return readdirSync(join(root, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return files(path, pattern);
    return pattern.test(entry.name) ? [relative(root, join(root, path))] : [];
  });
}

const readAll = (paths) => Object.fromEntries(paths.map((path) => [path, readFileSync(join(root, path), 'utf8')]));

/** What is wrong with the custom codes, given the text of the migrations and of src by path. */
export function codeProblems(
  migrations = readAll(files('db/migrations', /\.sql$/)),
  sources = readAll([...files('src', /\.tsx?$/), ...files('supabase/functions', /\.ts$/)]),
) {
  const raised = new Set(Object.values(migrations).flatMap((sql) => [...sql.matchAll(raisedCode)].map((m) => m[1])));
  const names = new Map([...sources[namesFile].matchAll(namedCode)].map((match) => [match[2], match[1]]));
  const functionNames = Object.entries(sources).filter(([path]) => functionNamesFile.test(path));
  const others = Object.entries(sources).filter(([path]) => path !== namesFile && !functionNamesFile.test(path));
  const mapped = (name) => others.some(([, text]) => text.includes(`[errorCodes.${name}]:`));
  const custom = [...names.keys()].filter((code) => code.startsWith('P4'));
  return [
    ...[...raised]
      .filter((code) => !names.has(code))
      .sort()
      .map((code) => `${code} is raised by the database and has no name`),
    ...custom
      .filter((code) => !raised.has(code))
      .map((code) => `${code} (${names.get(code)}) is raised by no migration`),
    ...custom
      .filter((code) => raised.has(code) && !mapped(names.get(code)))
      .map((code) => `${code} (${names.get(code)}) has no message in any table`),
    ...functionNames.flatMap(([path, text]) =>
      [...text.matchAll(namedCode)]
        .filter(([, name, code]) => names.get(code) !== name)
        .map(([, name, code]) => `${path}: ${name} is not the name of ${code} in ${namesFile}`),
    ),
    ...others.flatMap(([path, text]) =>
      text
        .split('\n')
        .flatMap((line, index) => [...line.matchAll(literalCode)].map((match) => `${path}:${index + 1} ${match[0]}`)),
    ),
  ];
}

const kinds = ['offline', 'denied', 'gone', 'conflict', 'invalid', 'refused', 'unknown'];

const block = (text, name) =>
  text.match(new RegExp(`export const ${name}\\b[^=]*= \\{\\n([\\s\\S]*?)\\n\\}`))?.[1] ?? '';

/** The code names without a kind, and the kinds that are misspelt or name no code, in the text of the names file. */
export function kindProblems(source = readFileSync(join(root, namesFile), 'utf8')) {
  const names = [...block(source, 'errorCodes').matchAll(namedCode)].map((match) => match[1]);
  const given = new Map([...block(source, 'errorKinds').matchAll(namedCode)].map((match) => [match[1], match[2]]));
  return [
    ...names.filter((name) => !given.has(name)).map((name) => `${name} has no kind`),
    ...[...given].filter(([, kind]) => !kinds.includes(kind)).map(([name, kind]) => `${name}: ${kind} is not a kind`),
    ...[...given.keys()].filter((name) => !names.includes(name)).map((name) => `${name} has a kind and no code`),
  ];
}

test('every custom database code has a name and a message, and codes are written only in the names files', () => {
  assert.deepEqual(
    codeProblems(),
    [],
    `Name the code in ${namesFile} and give it a message in the repository's table.`,
  );
});

test('the check catches unnamed, stale, unmapped and literal codes', () => {
  const migrations = {
    'db/migrations/1_x.sql': [
      "raise exception 'Too many' using errcode = 'P4701';",
      "raise exception 'Not yours' using errcode='42501';",
      "raise exception 'Closed' using errcode='P4702';",
      "raise exception 'Unknown' using ERRCODE = 'P4703';",
    ].join('\n'),
  };
  const sources = {
    [namesFile]: [
      'export const errorCodes = {',
      "  notAllowed: '42501',",
      "  tooMany: 'P4701',",
      "  closed: 'P4702',",
      "  retired: 'P4799',",
      '} as const;',
    ].join('\n'),
    'src/features/x/xRepository.ts': [
      "const messages: CodeMessages = { [errorCodes.tooMany]: 'x.tooMany', [errorCodes.notAllowed]: 'x.denied' };",
      "if (error?.code === '40001') throw storageError('x.conflict');",
      "const limit = '12000';",
    ].join('\n'),
    'supabase/functions/feed/errorCodes.ts': [
      'export const errorCodes = {',
      "  notAllowed: '42501',",
      "  forbidden: '42501',",
      '} as const;',
    ].join('\n'),
    'supabase/functions/feed/index.ts': "const refusals = { [errorCodes.notAllowed]: 403, '40001': 409 };",
  };
  assert.deepEqual(codeProblems(migrations, sources), [
    'P4703 is raised by the database and has no name',
    'P4799 (retired) is raised by no migration',
    'P4702 (closed) has no message in any table',
    'supabase/functions/feed/errorCodes.ts: forbidden is not the name of 42501 in src/shared/supabase/errorCodes.ts',
    "src/features/x/xRepository.ts:2 '40001'",
    "src/features/x/xRepository.ts:3 '12000'",
    "supabase/functions/feed/index.ts:1 '40001'",
  ]);
});

test('every code name has a kind', { todo: 'red: every error code has a kind (Stage 5)' }, () => {
  assert.deepEqual(kindProblems(), [], `Give the name one of ${kinds.join(', ')} in errorKinds, in ${namesFile}.`);
});

test('the check catches a name without a kind, a misspelt kind and a kind without a code', () => {
  const source = [
    'export const errorCodes = {',
    "  notAllowed: '42501',",
    "  rowChanged: '40001',",
    "  tooMany: 'P4701',",
    '} as const;',
    '',
    'export const errorKinds: Readonly<Record<ErrorCodeName, ErrorKind>> = {',
    "  notAllowed: 'denied',",
    "  rowChanged: 'clash',",
    "  retired: 'refused',",
    '};',
  ].join('\n');
  assert.deepEqual(kindProblems(source), [
    'tooMany has no kind',
    'rowChanged: clash is not a kind',
    'retired has a kind and no code',
  ]);
});
