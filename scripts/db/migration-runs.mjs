/*
 * What the migration runner decides and does with each file, apart from the command line, so it
 * can be tested: which files are pending, changed or unknown against the recorded history, and
 * how one file is applied and recorded. migrate.mjs connects, reports and exits on failure;
 * tests/unit/shared/migration-runner.test.mjs runs these against PGlite.
 */

/**
 * The files against the history recorded in the database (version to row): files not applied
 * yet, files whose text changed since they were applied, rows with no file, and the latest version.
 */
export function compare(files, history) {
  const known = new Set(files.map((file) => file.version));
  return {
    pending: files.filter((file) => !history.has(file.version)),
    changed: files.filter((file) => history.has(file.version) && history.get(file.version).checksum !== file.checksum),
    unknown: [...history.values()].filter((row) => !known.has(row.version)),
    latest: [...history.keys()].at(-1),
  };
}

/** Whether a file manages its own transaction: it starts with `begin;`. */
export const ownsTransaction = (sql) => /^\s*begin\s*;/im.test(sql);

/**
 * Runs one file and records its version. Files that manage their own transaction run as
 * written, and their version is recorded right after; other files run in one transaction with
 * the record. On failure the transaction is rolled back and the error is thrown.
 * `client` needs only `query(text | { text, values })`.
 */
export async function applyMigration(client, file) {
  const record = {
    text: 'insert into myco_meta.schema_migrations(version, name, checksum) values ($1, $2, $3)',
    values: [file.version, file.name, file.checksum],
  };
  try {
    if (ownsTransaction(file.sql)) {
      await client.query(file.sql);
      await client.query(record);
    } else {
      await client.query('begin');
      await client.query(file.sql);
      await client.query(record);
      await client.query('commit');
    }
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  }
}
