/*
 * The dev server's port from MYCO_DEV_PORT: unset, Vite chooses; set, the server takes that port
 * or stops; anything that is not a port stops the server with the variable's name.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

const devPort = async () => (await import('../../../config/vite/devPort.ts')).devPort;

test(
  'without MYCO_DEV_PORT the dev server keeps choosing its own port',
  { todo: "red: the dev server's port is not read from MYCO_DEV_PORT" },
  async () => {
    const port = await devPort();
    assert.deepEqual(port(undefined), {});
    assert.deepEqual(port(''), {});
  },
);

test(
  'MYCO_DEV_PORT sets the port, and the server stops rather than take another',
  { todo: "red: the dev server's port is not read from MYCO_DEV_PORT" },
  async () => {
    const port = await devPort();
    assert.deepEqual(port('3000'), { port: 3000, strictPort: true });
  },
);

test(
  'a MYCO_DEV_PORT that is not a port says so by name',
  { todo: "red: the dev server's port is not read from MYCO_DEV_PORT" },
  async () => {
    const port = await devPort();
    for (const value of ['abc', '0', '65536', '30.5', '-1']) {
      assert.throws(() => port(value), /MYCO_DEV_PORT must be a port number/, value);
    }
  },
);
