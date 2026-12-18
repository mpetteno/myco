/*
 * The dev server's port, from MYCO_DEV_PORT in the env file of the mode (.env.development.local for
 * `npm run dev`, .env.remote.local for `npm run dev:remote`). Unset, Vite picks its own (5173, or
 * the next free one). Set, the server takes that port or stops, so an address saved on a phone stays
 * right. Not a VITE_ value: it never reaches the browser.
 */

import type { ServerOptions } from 'vite';

export function devPort(value: string | undefined): Pick<ServerOptions, 'port' | 'strictPort'> {
  if (!value) return {};
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`MYCO_DEV_PORT must be a port number from 1 to 65535, not "${value}".`);
  }
  return { port, strictPort: true };
}
