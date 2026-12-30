/*
 * The local stack asks of a password what the app's form asks and the hosted projects are set to,
 * so a rule the app forgets is seen here first. See docs/deployment.md, "Create a hosted project".
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the local account service is as strict with passwords as the app', () => {
  const config = read('supabase/config.jsonc');
  const form = read('src/features/account/components/NewPasswordFields.tsx');
  const [, minimum] = /MIN_PASSWORD_LENGTH = (\d+);/.exec(form);
  assert.match(config, new RegExp(`"minimum_password_length": ${minimum},`));
  assert.match(config, /"secure_password_change": true,/);
});
