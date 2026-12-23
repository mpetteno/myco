/*
 * When the workflow of GitHub Actions deploys, and where to: its conditions are read from
 * .github/workflows/deploy.yml and worked out here for each branch, tag and setting. A deploy is
 * off until the owner turns it on. See docs/deployment.md, "Continuous deployment".
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test(
  'nothing is deployed while its variable is not "on"',
  { todo: 'red: a push to main always deploys (Stage 9)' },
  () => {
    for (const event of ['push', 'workflow_dispatch']) {
      assert.equal(deploys(branch('main', event)), false);
      assert.equal(deploys(branch('dev', event)), false);
      assert.equal(deploys(branch('main', event), { DEPLOY_PROD: 'off' }), false);
      assert.equal(deploys(branch('main', event), { DEPLOY_PROD: 'on' }), true);
      assert.equal(deploys(branch('dev', event), { DEPLOY_DEV: 'on' }), true);
    }
  },
);

test(
  'the variable of one environment does not turn the other on',
  { todo: 'red: there are no variables (Stage 9)' },
  () => {
    assert.equal(deploys(branch('main'), { DEPLOY_DEV: 'on' }), false);
    assert.equal(deploys(branch('dev'), { DEPLOY_PROD: 'on' }), false);
  },
);

test('a tag named as a branch deploys nothing', { todo: 'red: a tag called main targets prod (Stage 9)' }, () => {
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
