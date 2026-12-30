/*
 * Create the next migration file: db/migrations/<YYYYMMDD><NNNN>_<name>.sql.
 * NNNN continues the counter of the existing files.
 *
 *   npm run db:new -- <name>
 */

import { readdir, writeFile } from 'node:fs/promises';

const directory = new URL('../../db/migrations/', import.meta.url);
const name = process.argv[2];

if (!/^[a-z][a-z0-9_]{0,60}$/.test(name ?? '')) {
  console.error('Usage: npm run db:new -- <name>   (lowercase letters, digits and underscores)');
  process.exit(1);
}

const versions = (await readdir(directory)).map((file) => /^(\d{8})(\d{4})_.+\.sql$/.exec(file)).filter(Boolean);
const counter = Math.max(0, ...versions.map((match) => Number(match[2]))) + 1;

const latest =
  versions
    .map((match) => match[1] + match[2])
    .sort()
    .at(-1) ?? '';

const now = new Date();
const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
const version = `${date}${String(counter).padStart(4, '0')}`;
if (counter > 9999) throw new Error('The 4-digit migration counter is exhausted.');
if (version <= latest) throw new Error(`New version ${version} would not sort after ${latest}. Check the system date.`);

const file = `${version}_${name}.sql`;

// No begin or commit: the runner applies the file in one transaction with its history row.
await writeFile(new URL(file, directory), `-- ${name.replaceAll('_', ' ')}\n\n`, { flag: 'wx' });
console.log(`Created db/migrations/${file}`);
