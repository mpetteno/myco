/*
 * Runs once before `npm test` starts the test files (Node's --test-global-setup):
 * builds the migrated database and leaves a dump of it for createDatabase to open.
 * The dump lives in a folder made for this run and removed after it, so no file
 * can open a database built from older migrations.
 */

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { MIGRATED_DATABASE_DUMP, migratedDatabase } from './database.mjs';

let folder;

export async function globalSetup() {
  folder = await mkdtemp(join(tmpdir(), 'myco-database-'));
  const db = await migratedDatabase();
  const path = join(folder, 'migrated.tar');
  await writeFile(path, Buffer.from(await (await db.dumpDataDir('none')).arrayBuffer()));
  await db.close();
  process.env[MIGRATED_DATABASE_DUMP] = path;
}

export async function globalTeardown() {
  if (folder) await rm(folder, { recursive: true, force: true });
}
