/*
 * What `npm run account` understands and does: a person's account made, its password reset, and
 * the right to edit the catalogue given or taken. The accounts are reached through a Supabase
 * client that holds the project's secret key (account.mjs makes it).
 * See docs/authentication.md, "Giving people access".
 */

import { randomInt } from 'node:crypto';

/** How the command is written, printed when it was written another way. */
export const usage = `npm run account -- add <email> [--admin]       makes an account
npm run account -- reset <email>               gives it a new temporary password
npm run account -- admin <email> [--remove]    lets it edit the catalogue, or no longer

Each works on the local stack. With --project <name> it works on the hosted project whose
address and secret key are in .env.account.<name>.local.`;

// The options of each action, beside --project.
const actions = { add: ['--admin'], reset: [], admin: ['--remove'] };

/** The command in `args`: the action, the email, its options and the project. Throws when it is not one. */
export function parseCommand(args) {
  const rest = [...args];
  let project;
  const at = rest.indexOf('--project');
  if (at >= 0) {
    [, project] = rest.splice(at, 2);
    if (!/^[\w-]+$/.test(project ?? '')) throw new Error('--project needs the name of a project.');
  }
  const [action, typed, ...options] = rest;
  if (!Object.hasOwn(actions, action ?? '')) throw new Error('Say what to do: add, reset or admin.');
  const email = (typed ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error(`"${typed ?? ''}" is not an email address.`);
  const unknown = options.find((option) => !actions[action].includes(option));
  if (unknown) throw new Error(`${action} does not take ${unknown}.`);
  return { action, email, option: options.length > 0, project };
}

/** The option npm kept for itself, when the command was written without the `--` before its own options. */
export function optionTakenByNpm(environment) {
  return ['--project', '--admin', '--remove'].find((option) => `npm_config_${option.slice(2)}` in environment);
}

/** The command in words, for the question asked before a hosted project is changed. */
export function describeCommand({ action, email, option }) {
  if (action === 'add') return `make an account for ${email}${option ? ' that can edit the catalogue' : ''}`;
  if (action === 'reset') return `give ${email} a new temporary password and sign them out everywhere`;
  return option ? `stop ${email} editing the catalogue` : `let ${email} edit the catalogue`;
}

/** Does `command` through `client` and hands `say` each line to print. Throws when it cannot. */
export async function runCommand({ action, email, option }, client, say) {
  if (action === 'add') {
    const password = temporaryPassword();
    const id = await makeAccount(client, email, password);
    say(`Made an account for ${email}.`);
    sayPassword(password, say);
    if (option) {
      await allowCatalogue(client, id);
      say(`${email} can edit the catalogue.`);
    }
    return;
  }
  const id = await accountId(client, email);
  if (action === 'reset') {
    const password = temporaryPassword();
    // Auth ends every session of an account whose password is set this way.
    const attributes = { password, user_metadata: { must_change_password: true } };
    answered(await client.auth.admin.updateUserById(id, attributes));
    say(`${email} has a new password, and is signed out on every device within the hour.`);
    sayPassword(password, say);
  } else if (option) {
    answered(await client.from('catalogue_administrators').delete().eq('user_id', id));
    say(`${email} can no longer edit the catalogue.`);
  } else {
    await allowCatalogue(client, id);
    say(`${email} can edit the catalogue.`);
  }
}

/** A password to read out or copy once: letters and digits that are not mistaken for each other. */
export function temporaryPassword() {
  const letters = 'abcdefghijkmnpqrstuvwxyz';
  const kinds = [letters, letters.replace('i', '').toUpperCase(), '23456789'];
  const all = kinds.join('');
  const pick = (from) => from[randomInt(from.length)];
  for (;;) {
    const password = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => pick(all)).join('')).join('-');
    // One of each kind, for a project that asks for them.
    if (kinds.every((kind) => password.split('').some((letter) => kind.includes(letter)))) return password;
  }
}

async function makeAccount(client, email, password) {
  const { data, error } = await client.auth.admin.createUser({
    email,
    password,
    // The owner vouches for the address: no email is sent, and a garden can be shared with it.
    email_confirm: true,
    user_metadata: { must_change_password: true },
  });
  if (error?.code === 'email_exists')
    throw new Error(`${email} has an account already. For a new password: npm run account -- reset ${email}`);
  return answered({ data, error }).user.id;
}

// The id of the account with exactly this email, looked for page by page: Auth has no search by email.
async function accountId(client, email) {
  for (let page = 1; ; page++) {
    const { users } = answered(await client.auth.admin.listUsers({ page, perPage: 200 }));
    const found = users.find((user) => user.email?.toLowerCase() === email);
    if (found) return found.id;
    if (users.length === 0) throw new Error(`No account has the email ${email}.`);
  }
}

async function allowCatalogue(client, id) {
  const row = { user_id: id };
  answered(
    await client.from('catalogue_administrators').upsert(row, { onConflict: 'user_id', ignoreDuplicates: true }),
  );
}

function sayPassword(password, say) {
  say(`Temporary password: ${password}`);
  say('Give it to them yourself: it is not kept anywhere. Myco asks them for their own when they sign in.');
}

function answered({ data, error }) {
  if (error) throw new Error(error.message || error.code || 'The project gave no answer.');
  return data;
}
