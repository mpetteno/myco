/*
 * Loads a file of care rules into the catalogue of a database, in one transaction.
 *
 *   node scripts/data/load-care-rules.mjs [file] [--dry-run]
 *     file: a care file; without it db/care-rules.json, the rules that come with the repository
 *     --dry-run: says what would change and writes nothing
 *
 * It writes care_rules as the database's owner, past the catalogue functions and their versions,
 * and brings a rule the app changed back to the file: for a catalogue without these rules, not
 * for one imported from a catalogue file, which has them already.
 *
 * Target: MYCO_DATABASE_URL, a Supabase database. Without it the local Supabase stack that
 * `npm run db:start` started from this folder is used.
 * See docs/catalogues.md, "Care after planting".
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import pg from 'pg';

import { connectionOptions, targetDatabase } from '../db/connection.mjs';
import { loadCareRules } from './care-rules.mjs';

const ownFile = new URL('../../db/care-rules.json', import.meta.url);

const flags = process.argv.slice(2).filter((word) => word.startsWith('--'));
const [chosen] = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const dryRun = flags.includes('--dry-run');

function fail(message) {
  console.error(`load-care-rules: ${message}`);
  process.exit(1);
}

if (flags.some((flag) => flag !== '--dry-run')) fail('The only flag is --dry-run.');

const url = targetDatabase();
const contents = JSON.parse(await readFile(chosen ? resolve(chosen) : ownFile, 'utf8'));
const client = new pg.Client({ ...connectionOptions(url), application_name: 'myco-care-rules' });
await client.connect();

try {
  await client.query('begin');
  const counts = await loadCareRules((statement, values) => client.query(statement, values), contents);
  await client.query(dryRun ? 'rollback' : 'commit');
  const { hostname, port, pathname } = new URL(url);
  console.log(
    `${dryRun ? 'Dry run on' : 'Loaded into'} ${hostname}:${port || 5432}${pathname}: ` +
      `${counts.added} added, ${counts.changed} changed, ${counts.unchanged} unchanged.`,
  );
} catch (error) {
  await client.query('rollback').catch(() => {});
  console.error(`load-care-rules: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
