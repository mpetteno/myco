/*
 * Creates (or updates) a confirmed catalogue administrator in the LOCAL stack.
 *
 *   npm run db:admin                                  uses .env.development.local
 *   npm run db:admin -- --email you@example.test --password 'long-password'
 *
 * Email and password come from the flags, else MYCO_ADMIN_EMAIL and
 * MYCO_ADMIN_PASSWORD (set them in .env.development.local; they are not VITE_
 * variables, so they never reach the browser), else local defaults. With the
 * default password the app asks for a new one at first sign-in.
 * It refuses to run against anything but the local Supabase stack. For any other account, and for
 * a hosted project, see scripts/accounts/account.mjs.
 */

import { existsSync } from 'node:fs';

import pg from 'pg';

import { localStack } from './local-stack.mjs';

const envFile = new URL('../../.env.development.local', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const flag = (name) => {
  const index = process.argv.indexOf(`--${name}`);
  return index > 0 ? process.argv[index + 1] : undefined;
};

const email = (flag('email') ?? process.env.MYCO_ADMIN_EMAIL ?? 'admin@myco.local').trim().toLowerCase();
const chosen = flag('password') ?? process.env.MYCO_ADMIN_PASSWORD;
const password = chosen ?? 'myco-local-admin';

// The built-in default is public, so the app makes the account replace it at
// first sign-in. A password you configured is used as is.
const mustChangePassword = chosen === undefined;

function fail(message) {
  console.error(`create-admin: ${message}`);
  process.exit(1);
}

if (!/^[^@\s]+@[^@\s]+$/.test(email)) fail(`"${email}" is not an email address.`);
if (password.length < 8) fail('The password needs at least 8 characters.');

if (process.env.MYCO_DATABASE_URL)
  fail('MYCO_DATABASE_URL is set. This script only seeds the local stack; unset it first.');

let status;

try {
  status = localStack();
} catch (error) {
  fail(error.message);
}

const admin = async (path, init = {}) => {
  const response = await fetch(`${status.API_URL}/auth/v1/admin/${path}`, {
    ...init,
    headers: {
      apikey: status.SERVICE_ROLE_KEY,
      Authorization: `Bearer ${status.SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
  });
  const body = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, body };
};

const db = new pg.Client({ connectionString: status.DB_URL });
await db.connect();

try {
  const existing = (await db.query('select id from auth.users where lower(email) = $1', [email])).rows[0];
  const attributes = { password, email_confirm: true, user_metadata: { must_change_password: mustChangePassword } };
  const result = existing
    ? await admin(`users/${existing.id}`, { method: 'PUT', body: JSON.stringify(attributes) })
    : await admin('users', { method: 'POST', body: JSON.stringify({ email, ...attributes }) });
  if (!result.ok)
    fail(
      `Auth refused the account (${result.status}): ${result.body.msg ?? result.body.message ?? JSON.stringify(result.body)}`,
    );
  const id = result.body.id ?? existing.id;
  await db.query('insert into public.catalogue_administrators (user_id) values ($1) on conflict (user_id) do nothing', [
    id,
  ]);
  console.log(
    `${existing ? 'Updated' : 'Created'} catalogue administrator ${email} (password ${
      mustChangePassword ? `"${password}", to be replaced at first sign-in` : 'as configured'
    }).`,
  );
} finally {
  await db.end();
}
