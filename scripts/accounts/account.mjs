/*
 * Gives people access to Myco, on the local stack or on a hosted project:
 *
 *   npm run account -- add ann@example.com
 *   npm run account -- reset ann@example.com --project myco-prod
 *
 * account-command.mjs says what each action does. A hosted project's secret key opens all of its
 * data, so it is read from .env.account.<name>.local on this computer, which Git ignores, and a
 * hosted project is changed only after the answer yes.
 */

import { existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseEnv } from 'node:util';

import { createClient } from '@supabase/supabase-js';

import { isLocal, localStack } from '../db/local-stack.mjs';
import { describeCommand, optionTakenByNpm, parseCommand, runCommand, usage } from './account-command.mjs';

try {
  await main();
} catch (error) {
  console.error(`account: ${error.message}`);
  process.exitCode = 1;
}

async function main() {
  const command = readCommand();
  const { url, key } = command.project === undefined ? localProject() : hostedProject(command.project);
  if (!isLocal(url) && !(await agreed(command, url))) throw new Error('Nothing was changed.');
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  console.log(`On ${isLocal(url) ? 'the local stack' : `the hosted project ${new URL(url).host}`}:`);
  await runCommand(command, client, (line) => console.log(line));
}

function readCommand() {
  try {
    const taken = optionTakenByNpm(process.env);
    if (taken) throw new Error(`npm took ${taken} for itself: write -- before the action.`);
    return parseCommand(process.argv.slice(2));
  } catch (error) {
    throw new Error(`${error.message}\n\n${usage}`, { cause: error });
  }
}

function localProject() {
  const { API_URL, SERVICE_ROLE_KEY } = localStack();
  return { url: API_URL, key: SERVICE_ROLE_KEY };
}

function hostedProject(name) {
  const file = `.env.account.${name}.local`;
  const path = new URL(`../../${file}`, import.meta.url);
  const settings = existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {};
  const { MYCO_SUPABASE_URL: url, MYCO_SUPABASE_SECRET_KEY: key } = settings;
  if (!url || !key)
    throw new Error(`Put MYCO_SUPABASE_URL and MYCO_SUPABASE_SECRET_KEY of the project in ${file} first.`);
  if (key.startsWith('sb_publishable_')) throw new Error(`${file} has the publishable key; this needs the secret key.`);
  return { url, key };
}

async function agreed(command, url) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  // No answer, as when nobody is there to give one, is a no.
  const closed = new Promise((resolve) => prompt.once('close', () => resolve('')));
  const question = `This will ${describeCommand(command)}, in the hosted project ${new URL(url).host}.\nType yes to go on: `;
  const answer = await Promise.race([prompt.question(question), closed]);
  prompt.close();
  return answer.trim().toLowerCase() === 'yes';
}
