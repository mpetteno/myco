/*
 * How the migration runner reaches a database: a hosted one only over a connection that is
 * encrypted and whose certificate is Supabase's, whatever its address asks for, as the address
 * carries the database password. See docs/deployment.md, "Migrations".
 */

import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';

import pg from 'pg';

import { connectionOptions, targetDatabase } from '../../../scripts/db/connection.mjs';

const hosted = 'postgresql://postgres.ref:secret@aws-0-eu-central-1.pooler.supabase.com:5432/postgres';

test('a hosted database is reached only with a verified certificate', () => {
  for (const url of [hosted, `${hosted}?sslmode=disable`, `${hosted}?sslmode=no-verify`, `${hosted}?ssl=0`]) {
    const { ssl } = new pg.Client(connectionOptions(url)).connectionParameters;
    assert.equal(ssl.rejectUnauthorized, true, url);
    assert.match(ssl.ca, /^-----BEGIN CERTIFICATE-----/, url);
  }
});

test('the rest of the address stays as it is', () => {
  const { user, host, port, database } = new pg.Client(
    connectionOptions(`${hosted}?sslmode=require&options=-c%20search_path%3Dpublic`),
  ).connectionParameters;
  assert.deepEqual(
    [user, host, port, database],
    ['postgres.ref', 'aws-0-eu-central-1.pooler.supabase.com', 5432, 'postgres'],
  );
});

test('the local stack, which has no certificate, is reached without one', () => {
  for (const host of ['127.0.0.1', 'localhost'])
    assert.equal(connectionOptions(`postgresql://postgres:postgres@${host}:54322/postgres`).ssl, false);
});

test('without an address of its own, a script works on the database of the stack its folder runs', () => {
  const stack = () => ({ DB_URL: 'postgresql://postgres:postgres@127.0.0.1:54422/postgres' });
  assert.equal(targetDatabase({}, stack), 'postgresql://postgres:postgres@127.0.0.1:54422/postgres');
  assert.equal(
    targetDatabase({ MYCO_DATABASE_URL: '  ' }, stack),
    'postgresql://postgres:postgres@127.0.0.1:54422/postgres',
  );
});

test('the address MYCO_DATABASE_URL gives is the one worked on, and the local stack is not asked', () => {
  const stack = () => assert.fail('the local stack was asked');
  assert.equal(targetDatabase({ MYCO_DATABASE_URL: ` ${hosted} ` }, stack), hosted);
});

test('a hosted database that offers no encryption is refused before the password is sent', async (context) => {
  const received = [];
  const server = createServer((socket) => {
    socket.on('data', (data) => {
      received.push(data.toString('latin1'));
      // The first message asks for encryption, answered no; a client that goes on anyway is hung up on.
      if (received.length === 1 && data.length === 8) socket.write('N');
      else socket.end();
    });
    socket.on('error', () => {});
  });
  await new Promise((listening) => server.listen(0, '127.0.0.1', listening));
  context.after(() => server.close());
  // The server stands on this computer; the address is a hosted one.
  const options = connectionOptions(hosted.replace(/@.*?:5432/, `@db.example.com:${server.address().port}`));
  const client = new pg.Client({
    ...options,
    connectionString: options.connectionString.replace('db.example.com', '127.0.0.1'),
  });
  await assert.rejects(client.connect(), /does not support SSL/);
  assert.equal(received.length, 1);
  assert.doesNotMatch(received.join(''), /postgres|secret/);
});
