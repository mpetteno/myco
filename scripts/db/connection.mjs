/*
 * How the migration runner reaches the database of an address. A hosted one only over an
 * encrypted connection whose certificate comes from Supabase, whatever the address asks for,
 * because the address carries the database password: supabase-root-2021.crt is the root of the
 * certificates of Supabase's databases and poolers (the dashboard, Database settings, offers the
 * same file). The local stack has no certificate.
 * See docs/deployment.md, "Migrations".
 */

import { readFileSync } from 'node:fs';

import { isLocal, localStack } from './local-stack.mjs';

const rootCertificate = readFileSync(new URL('./supabase-root-2021.crt', import.meta.url), 'utf8');

// What an address can say about encryption. `pg` lets these win over the `ssl` it is given.
const encryptionParameters = ['ssl', 'sslmode', 'sslrootcert', 'sslcert', 'sslkey', 'sslnegotiation'];

/** What `pg` connects with to reach the database at `address`. */
export function connectionOptions(address) {
  if (isLocal(address)) return { connectionString: address, ssl: false };
  const url = new URL(address);
  for (const name of encryptionParameters) url.searchParams.delete(name);
  return { connectionString: url.href, ssl: { ca: rootCertificate, rejectUnauthorized: true } };
}

/**
 * The address of the database a script works on: the one `MYCO_DATABASE_URL` gives, or the
 * database of the local stack that the folder it runs in has started. Never a port written
 * here: a second copy of the repository has a stack of its own, on other ports.
 */
export function targetDatabase(environment = process.env, stack = localStack) {
  return environment.MYCO_DATABASE_URL?.trim() || stack().DB_URL;
}
