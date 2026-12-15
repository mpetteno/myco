/*
 * The local Supabase stack the browser smoke tests run against, and the
 * throwaway accounts they sign in with. Every call refuses a stack that is not
 * on this machine, so the tests cannot touch a hosted project. Deleting an
 * account deletes its gardens too (gardens.owner_id cascades).
 */

import { execFileSync } from 'node:child_process';

let status;

/** The local stack's API URL and service key, read from `supabase status`. */
export function localStack() {
  if (status) return status;
  let values;
  try {
    values = Object.fromEntries(
      execFileSync('npx', ['supabase', 'status', '-o', 'env'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .split('\n')
        .map((line) => /^([A-Z_]+)="?(.*?)"?$/.exec(line))
        .filter(Boolean)
        .map(([, key, value]) => [key, value]),
    );
  } catch {
    throw new Error('The local stack is not running. Start it with npm run db:start.');
  }
  if (!values.API_URL || !values.SERVICE_ROLE_KEY) throw new Error('Could not read the local stack status.');
  if (!['127.0.0.1', 'localhost'].includes(new URL(values.API_URL).hostname))
    throw new Error(`The stack at ${values.API_URL} is not local. The smoke tests run only on the local stack.`);
  status = { apiUrl: values.API_URL, serviceKey: values.SERVICE_ROLE_KEY };
  return status;
}

async function admin(path, init = {}) {
  const { apiUrl, serviceKey } = localStack();
  const response = await fetch(`${apiUrl}/auth/v1/admin/${path}`, {
    ...init,
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Auth refused ${path} (${response.status}): ${body.msg ?? body.message ?? ''}`);
  return body;
}

/** A new confirmed account with a random address, and the password to sign in with. */
export async function createAccount() {
  const email = `smoke-${crypto.randomUUID()}@example.test`;
  const password = `smoke-${crypto.randomUUID()}`;
  const { id } = await admin('users', {
    method: 'POST',
    body: JSON.stringify({ email, password, email_confirm: true }),
  });
  return { id, email, password };
}

/** Deletes an account made by createAccount, with its gardens. */
export async function deleteAccount({ id }) {
  await admin(`users/${id}`, { method: 'DELETE' });
}
