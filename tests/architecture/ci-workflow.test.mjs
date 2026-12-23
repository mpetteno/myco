/*
 * The checks GitHub Actions runs on a pull request. The tests run in halves, side by side, so the
 * rule that asks for `validate` needs one job that waits for all of them: a half that nobody waits
 * for, or an option Node ignores, would leave tests unrun with a green check.
 * See docs/deployment.md, "Continuous deployment".
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const workflow = read('.github/workflows/deploy.yml');

// The text of one job, up to the next one.
function job(name) {
  const [, rest] = workflow.split(new RegExp(`^ {2}${name}:\\n`, 'm'));
  assert.ok(rest, `The workflow has no job ${name}.`);
  return rest.split(/^ {2}[\w-]+:\n/m)[0];
}

test(
  'every action is pinned to a commit, with its version beside it',
  { todo: 'red: they are pinned by tag (Stage 9)' },
  () => {
    const uses = [...workflow.matchAll(/uses: (.*)/g)].map(([, action]) => action);
    assert.ok(uses.length > 0);
    assert.deepEqual(
      uses.filter((action) => !/^[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/.test(action)),
      [],
    );
  },
);

test('the Node version is written in one file', { todo: 'red: each job writes its own (Stage 9)' }, () => {
  assert.match(read('.node-version'), /^\d+\n$/);
  assert.doesNotMatch(workflow, /node-version:/);
  assert.equal(workflow.match(/setup-node@/g).length, workflow.match(/node-version-file: \.node-version/g)?.length);
});

test('the parts of the tests are all of them', { todo: 'red: the tests run in one job (Stage 9)' }, () => {
  const tests = job('tests');
  const parts = /part: \[(.*)\]/.exec(tests)[1].split(', ').map(Number);
  assert.deepEqual(
    parts,
    parts.map((_, index) => index + 1),
  );
  assert.match(tests, new RegExp(`TEST_SHARD: \\$\\{\\{ matrix\\.part \\}\\}/${parts.length}\\n`));
  // Node ignores an option written after the files, and would run every test in every part.
  assert.match(
    JSON.parse(read('package.json')).scripts['test:random'],
    / --test-shard=\$\{TEST_SHARD:-1\/1\} .*"tests\//,
  );
});

test(
  'validate waits for every part and passes only when all passed',
  { todo: 'red: validate is the tests (Stage 9)' },
  () => {
    const validate = job('validate');
    const needs = /needs: \[(.*)\]/.exec(validate)[1].split(', ');
    assert.deepEqual(needs, ['tests', 'build']);
    assert.match(validate, /^ {4}if: always\(\)$/m);
    assert.ok(validate.includes(`RESULTS: \${{ join(needs.*.result, ' ') }}`));
    assert.ok(validate.includes(`[ "$RESULTS" = "${needs.map(() => 'success').join(' ')}" ]`));
  },
);

test(
  'a new push stops the older run of its pull request, and never a run of a branch',
  { todo: 'red: old runs go on (Stage 9)' },
  () => {
    assert.match(
      workflow,
      /^concurrency:\n {2}group: \$\{\{ github\.event_name == 'pull_request' && github\.ref \|\| github\.run_id \}\}\n {2}cancel-in-progress: true\n/m,
    );
  },
);
