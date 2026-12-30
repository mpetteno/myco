/*
 * The addresses and keys of the LOCAL Supabase stack, as `supabase status` prints them. A stack
 * that is not on this computer is refused.
 */

import { execFileSync } from 'node:child_process';

/** Whether `url` leads to this computer. */
export const isLocal = (url) => ['127.0.0.1', 'localhost'].includes(new URL(url).hostname);

/** The stack's settings by name (API_URL, DB_URL, SERVICE_ROLE_KEY…). Throws when it does not run. */
export function localStack() {
  let printed;
  try {
    printed = execFileSync('npx', ['supabase', 'status', '-o', 'env'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    throw new Error('The local stack is not running. Start it with npm run db:start.');
  }
  const status = Object.fromEntries(
    printed
      .split('\n')
      .map((line) => /^([A-Z_]+)="?(.*?)"?$/.exec(line))
      .filter(Boolean)
      .map(([, key, value]) => [key, value]),
  );
  if (!status.API_URL || !status.DB_URL || !status.SERVICE_ROLE_KEY)
    throw new Error('Could not read the local stack status.');
  if (!isLocal(status.API_URL) || !isLocal(status.DB_URL)) throw new Error('The stack is not local.');
  return status;
}
