/*
 * The naming rule for db/migrations: a twelve-digit version, an underscore, a lower-case name and .sql,
 * and no version used twice. The migration runner refuses a folder that breaks it, and
 * tests/architecture/migrations.test.mjs checks it on every test run, before any database exists.
 */

/** A migration file name; the first group is the version, the second the name. */
export const MIGRATION_FILE_NAME = /^(\d{12})_([a-z0-9_]+)\.sql$/;

/** What is wrong with these .sql file names, in the runner's words: unexpected names first, then reused versions. */
export function migrationNameProblems(names) {
  const unexpected = names
    .filter((name) => !MIGRATION_FILE_NAME.test(name))
    .map((name) => `Unexpected migration file name: ${name}. Use npm run db:new <name>.`);
  if (unexpected.length) return unexpected;
  const versions = new Set();
  const reused = [];
  for (const name of names) {
    const version = MIGRATION_FILE_NAME.exec(name)[1];
    if (versions.has(version)) reused.push(`Two migration files use version ${version}.`);
    versions.add(version);
  }
  return reused;
}
