/*
 * The command that gives people access: how it is written, and what it asks of the project's
 * accounts, which stand in for Supabase here.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  describeCommand,
  parseCommand,
  runCommand,
  temporaryPassword,
} from '../../../scripts/accounts/account-command.mjs';

// A project with `emails` for accounts, and the ids of the administrators of its catalogue.
function project(emails, { failAdmins = false } = {}) {
  const users = emails.map((email, index) => ({ id: `id-${index}`, email, updates: [] }));
  const admins = new Set();
  const lines = [];
  const client = {
    auth: {
      admin: {
        async createUser(attributes) {
          if (users.some((user) => user.email === attributes.email))
            return { data: { user: null }, error: { code: 'email_exists', message: 'Exists' } };
          const user = { id: `id-${users.length}`, ...attributes, updates: [] };
          users.push(user);
          return { data: { user }, error: null };
        },
        listUsers: async ({ page, perPage }) => ({
          data: { users: users.slice((page - 1) * perPage, page * perPage) },
          error: null,
        }),
        async updateUserById(id, attributes) {
          users.find((user) => user.id === id).updates.push(attributes);
          return { data: {}, error: null };
        },
      },
    },
    from(table) {
      assert.equal(table, 'catalogue_administrators');
      return {
        async upsert({ user_id }) {
          if (failAdmins) return { data: null, error: { message: 'Refused' } };
          admins.add(user_id);
          return { data: null, error: null };
        },
        delete: () => ({
          async eq(_, id) {
            admins.delete(id);
            return { data: null, error: null };
          },
        }),
      };
    },
  };
  const run = (...args) => runCommand(parseCommand(args), client, (line) => lines.push(line));
  return { users, admins, lines, run };
}

const said = (lines) => /Temporary password: (\S+)/.exec(lines.join('\n'))?.[1];

test('add makes a confirmed account that must change the temporary password it prints', async () => {
  const { users, admins, lines, run } = project([]);
  await run('add', ' Ann@Example.com ');
  const [ann] = users;
  assert.equal(ann.email, 'ann@example.com');
  assert.equal(ann.email_confirm, true);
  assert.deepEqual(ann.user_metadata, { must_change_password: true });
  assert.equal(said(lines), ann.password);
  assert.equal(admins.size, 0);
});

test('add --admin also lets the account edit the catalogue', async () => {
  const { users, admins, run } = project([]);
  await run('add', 'ann@example.com', '--admin');
  assert.deepEqual([...admins], [users[0].id]);
});

test('an account made without its right on the catalogue still prints its password', async () => {
  const { lines, run } = project([], { failAdmins: true });
  await assert.rejects(run('add', 'ann@example.com', '--admin'), /Refused/);
  assert.ok(said(lines));
});

test('add on an email with an account changes nothing and names reset', async () => {
  const { users, lines, run } = project(['ann@example.com']);
  await assert.rejects(run('add', 'ann@example.com'), /has an account already.*reset ann@example\.com/);
  assert.deepEqual(users[0].updates, []);
  assert.deepEqual(lines, []);
});

test('reset sets a temporary password on exactly that account, however many there are', async () => {
  const others = Array.from({ length: 450 }, (_, index) => `ann${index}@example.com`);
  const { users, lines, run } = project([...others, 'ann@example.com']);
  await run('reset', 'ann@example.com');
  assert.deepEqual(users.at(-1).updates, [{ password: said(lines), user_metadata: { must_change_password: true } }]);
  assert.ok(users.slice(0, -1).every((user) => user.updates.length === 0));
});

test('admin gives the right on the catalogue, and admin --remove takes it', async () => {
  const { admins, run } = project(['ann@example.com']);
  await run('admin', 'ann@example.com');
  assert.deepEqual([...admins], ['id-0']);
  await run('admin', 'ann@example.com', '--remove');
  assert.equal(admins.size, 0);
});

test('an email without an account is named', async () => {
  const { run } = project(['ann@example.com']);
  await assert.rejects(run('reset', 'bob@example.com'), /No account has the email bob@example\.com/);
});

test('a command that is not one is refused before anything is asked', () => {
  for (const [args, reason] of [
    [[], /add, reset or admin/],
    [['toString', 'ann@example.com'], /add, reset or admin/],
    [['add'], /not an email address/],
    [['add', 'ann'], /not an email address/],
    [['reset', 'ann@example.com', '--admin'], /reset does not take --admin/],
    [['add', 'ann@example.com', '--project'], /--project needs/],
    [['add', 'ann@example.com', '--project', '../prod'], /--project needs/],
  ])
    assert.throws(() => parseCommand(args), reason);
});

test('the question before a hosted project says what will happen', () => {
  const command = parseCommand(['admin', 'ann@example.com', '--remove', '--project', 'myco-prod']);
  assert.equal(command.project, 'myco-prod');
  assert.equal(describeCommand(command), 'stop ann@example.com editing the catalogue');
});

test('a temporary password is long, has each kind of character, and none that is mistaken', () => {
  for (let count = 0; count < 200; count++)
    assert.match(
      temporaryPassword(),
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*[2-9])[a-km-np-zA-HJ-NP-Z2-9]{4}(-[a-km-np-zA-HJ-NP-Z2-9]{4}){3}$/,
    );
});

test(
  'an option npm took for itself, without the --, is named',
  { todo: 'red: the command runs without it' },
  async () => {
    const { optionTakenByNpm } = await import('../../../scripts/accounts/account-command.mjs');
    assert.equal(optionTakenByNpm({ npm_config_project: 'myco-prod' }), '--project');
    assert.equal(optionTakenByNpm({ npm_config_remove: 'true' }), '--remove');
    assert.equal(optionTakenByNpm({ npm_config_admin: 'true' }), '--admin');
    assert.equal(optionTakenByNpm({ npm_config_cache: '/tmp', PATH: '/bin' }), undefined);
  },
);
