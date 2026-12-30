/*
 * When the workflow of GitHub Actions deploys, and where to: its conditions are read from
 * .github/workflows/deploy.yml and worked out here for each branch, tag and setting. A deploy is
 * off until the owner turns it on. See docs/deployment.md, "Continuous deployment".
 */

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const workflow = readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const deployJob = workflow.slice(workflow.indexOf('\n  deploy:\n'));

// The value of a key of the deploy job: on its own line, or folded (`>-`) over the lines below it.
function jobValue(key) {
  const found = new RegExp(`^ {4}${key}: (?:>-\\n((?: {6}.*\\n)+)|(.*))`, 'm').exec(deployJob);
  assert.ok(found, `The deploy job has no ${key}.`);
  return (found[1] ?? found[2]).replace(/\s+/g, ' ').trim();
}

// Works out an expression of the workflow. The ones here use only comparisons of texts, && and ||,
// which JavaScript reads the same way; a variable nobody set equals no text.
function value(expression, { github, vars = {} }) {
  const code = expression.replace(/^\$\{\{(.*)\}\}$/, '$1');
  assert.match(
    code,
    /^(?:[\s()]|&&|\|\||[!=]=|'[^']*'|(?:github|vars)\.\w+)+$/,
    'An expression this test cannot read.',
  );
  return runInNewContext(code, { github, vars });
}

const branch = (name, event_name = 'push') => ({ event_name, ref: `refs/heads/${name}`, ref_name: name });
const tag = (name) => ({ event_name: 'workflow_dispatch', ref: `refs/tags/${name}`, ref_name: name });
const allOn = { DEPLOY_DEV: 'on', DEPLOY_PROD: 'on' };

const deploys = (github, vars) => value(jobValue('if'), { github, vars });
const environment = (github) => value(jobValue('environment'), { github });

test('nothing is deployed while its variable is not "on"', () => {
  for (const event of ['push', 'workflow_dispatch']) {
    assert.equal(deploys(branch('main', event)), false);
    assert.equal(deploys(branch('dev', event)), false);
    assert.equal(deploys(branch('main', event), { DEPLOY_PROD: 'off' }), false);
    assert.equal(deploys(branch('main', event), { DEPLOY_PROD: 'on' }), true);
    assert.equal(deploys(branch('dev', event), { DEPLOY_DEV: 'on' }), true);
  }
});

test('the variable of one environment does not turn the other on', () => {
  assert.equal(deploys(branch('main'), { DEPLOY_DEV: 'on' }), false);
  assert.equal(deploys(branch('dev'), { DEPLOY_PROD: 'on' }), false);
});

test('a tag named as a branch deploys nothing', () => {
  assert.equal(deploys(tag('main'), allOn), false);
  assert.equal(deploys(tag('dev'), allOn), false);
});

test('a pull request and another branch deploy nothing', () => {
  assert.equal(deploys(branch('main', 'pull_request'), allOn), false);
  assert.equal(deploys(branch('stage/9a-deploy-off', 'workflow_dispatch'), allOn), false);
});

test('main deploys to prod, and dev to dev', () => {
  assert.equal(environment(branch('main')), 'prod');
  assert.equal(environment(branch('dev')), 'dev');
});

// The steps of the deploy job in order, each with its text; a step without a name is named by what it runs.
const steps = deployJob
  .split(/^ {6}- /m)
  .slice(1)
  .map((text) => ({ name: /^name: (.*)/.exec(text)?.[1] ?? text.split('\n')[0], text }));

const position = (name) => {
  const found = steps.findIndex((step) => step.name === name);
  assert.ok(found >= 0, `The deploy job has no step "${name}".`);
  return found;
};

// The Worker of a branch: the workflow names an environment of wrangler.jsonc, or none for the Worker at its top.
function worker(github) {
  const settings = readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8');
  const { name, env } = JSON.parse(settings.replace(/^\s*\/\/.*$/gm, '').replace(/,(?=\s*[}\]])/g, ''));
  const [, expression] = /^ {6}WORKER_ENV: (.*)$/m.exec(deployJob);
  const chosen = value(expression, { github });
  return chosen === '' ? name : env[chosen].name;
}

test('each branch publishes the app on a Worker of its own', () => {
  assert.equal(worker(branch('main')), 'myco');
  assert.equal(worker(branch('dev')), 'myco-dev');
  assert.match(steps[position('Deploy frontend')].text, /run: npm run deploy:frontend -- --env "\$WORKER_ENV"\n/);
});

test('no step is left out on one of the branches', () => {
  assert.deepEqual(
    steps.filter(({ text }) => /^ {8}if:/m.test(text)).map(({ name }) => name),
    [],
  );
});

test('each secret reaches only the steps that use it', () => {
  const readers = (secret) => steps.filter(({ text }) => text.includes(`secrets.${secret} `)).map(({ name }) => name);
  assert.doesNotMatch(deployJob.split('    steps:')[0], /secrets\./);
  assert.deepEqual(readers('DATABASE_URL'), [
    'Check environment settings',
    'Pending migrations',
    'Apply migrations',
    'Check applied migrations',
  ]);
  assert.deepEqual(readers('SUPABASE_ACCESS_TOKEN'), [
    'Check environment settings',
    'Check Supabase access',
    'Deploy Edge Functions',
  ]);
  assert.deepEqual(readers('CLOUDFLARE_API_TOKEN'), ['Check environment settings', 'Deploy frontend']);
});

test('no package runs a script of its own while it is installed for a deploy', () => {
  assert.ok(steps[position('run: npm ci --ignore-scripts')]);
});

test('what can fail early does, before the database changes', () => {
  const order = [
    'Check environment settings',
    'Build frontend',
    'Check Supabase access',
    'Pending migrations',
    'Apply migrations',
    'Check applied migrations',
    'Deploy Edge Functions',
    'Deploy frontend',
  ].map(position);
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
});

test('publishing the Edge Functions waits for no answer, and deletes none', () => {
  const { text } = steps[position('Deploy Edge Functions')];
  assert.match(text, /run: npx supabase functions deploy .*--yes\b/);
  assert.doesNotMatch(text, /--prune/);
});

test('the Edge Functions and their access are listed in config.jsonc alone', () => {
  const { text } = steps[position('Deploy Edge Functions')];
  assert.doesNotMatch(text, /calendar-sync|cleanup-photos|--no-verify-jwt/);
  const functions = new URL('../../supabase/functions/', import.meta.url);
  const folders = readdirSync(functions, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const config = readFileSync(new URL('../config.jsonc', functions), 'utf8');
  for (const { name } of folders) assert.match(config, new RegExp(`"${name}": \\{\\s*"verify_jwt": false`));
});
