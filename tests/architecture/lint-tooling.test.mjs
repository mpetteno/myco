// The lint ratchet and the two React budget rules are this project's own code,
// so they are tested like any other: scripts/lint-baseline.mjs keeps warning
// counts from rising, and scripts/lint-react-budgets.mjs counts props and
// useState calls.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { compareWithBaseline, countWarnings, nextBaseline } from '../../scripts/lint-baseline.mjs';

const warning = (code) => ({ severity: 'warning', code });

test('warnings are counted per rule and errors are left out', () => {
  const counts = countWarnings([
    warning('eslint(max-depth)'),
    warning('eslint(max-depth)'),
    warning('react(refs)'),
    { severity: 'error', code: 'eslint(no-empty)' },
  ]);

  assert.deepEqual(counts, { 'eslint(max-depth)': 2, 'react(refs)': 1 });
});

test('a count above the baseline is reported as higher, and one below as lower', () => {
  const baseline = { 'eslint(max-depth)': 2, 'react(refs)': 3, 'eslint(max-params)': 1 };

  const same = compareWithBaseline({ 'eslint(max-depth)': 2, 'react(refs)': 3, 'eslint(max-params)': 1 }, baseline);
  const changed = compareWithBaseline({ 'eslint(max-depth)': 3, 'react(refs)': 2, 'eslint(max-lines)': 1 }, baseline);

  assert.deepEqual(same, { higher: [], lower: [] });
  assert.deepEqual(changed.higher, [
    { rule: 'eslint(max-depth)', found: 3, allowed: 2 },
    // A rule the baseline does not list is allowed no warnings.
    { rule: 'eslint(max-lines)', found: 1, allowed: 0 },
  ]);
  assert.deepEqual(changed.lower, [
    // A rule with no warnings left still differs from its recorded count.
    { rule: 'eslint(max-params)', found: 0, allowed: 1 },
    { rule: 'react(refs)', found: 2, allowed: 3 },
  ]);
});

test('recording the baseline accepts lower counts and refuses higher ones and unlisted rules', () => {
  const baseline = { 'eslint(max-depth)': 2, 'react(refs)': 3 };

  const first = nextBaseline({ 'react(refs)': 3, 'eslint(max-depth)': 2 }, undefined);
  const lower = nextBaseline({ 'eslint(max-depth)': 1 }, baseline);
  const higher = nextBaseline({ 'eslint(max-depth)': 3, 'react(refs)': 3 }, baseline);
  const unlisted = nextBaseline({ 'eslint(max-depth)': 2, 'eslint(max-lines)': 4 }, baseline);
  const added = nextBaseline({ 'eslint(max-depth)': 2, 'eslint(max-lines)': 4 }, baseline, ['eslint(max-lines)']);

  assert.deepEqual(first.refused, []);
  assert.deepEqual(Object.keys(first.recorded), ['eslint(max-depth)', 'react(refs)']);
  assert.deepEqual(lower, { recorded: { 'eslint(max-depth)': 1 }, refused: [] });
  assert.deepEqual(higher.refused, ['eslint(max-depth): 3 found, 2 allowed']);
  assert.deepEqual(unlisted.refused, ['eslint(max-lines): not in the baseline (4 found)']);
  assert.deepEqual(added.refused, []);
});

test('the budget rules count props and useState calls of components and hooks', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'myco-lint-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const plugin = fileURLToPath(new URL('../../scripts/lint-react-budgets.mjs', import.meta.url));
  writeFileSync(
    join(directory, '.oxlintrc.json'),
    JSON.stringify({
      plugins: [],
      jsPlugins: [plugin],
      categories: { correctness: 'off' },
      rules: { 'react-budgets/max-props': ['warn', { max: 3 }], 'react-budgets/max-use-state': ['warn', { max: 2 }] },
    }),
  );
  writeFileSync(
    join(directory, 'Fixture.tsx'),
    `import { useState } from 'react';
type Shared = { a: string; b: string; c: string };
export function Destructured({ a, b, c, d }: Shared & { d: string }) { return a + b + c + d; }
export function Named(props: Shared & { d: string }) { return props.a; }
export function Narrow({ a, b }: { a: string; b: string }) { return a + b; }
export function Elsewhere(props: Imported) { return props; }
export function Stateful() { useState(1); useState(2); useState(3); return null; }
export function useMany() { useState(1); useState(2); useState(3); }
export function useFew() { useState(1); useState(2); }
export function helper() { useState(1); useState(2); useState(3); }
`,
  );
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve('oxlint/package.json');
  const oxlint = join(dirname(packagePath), JSON.parse(readFileSync(packagePath, 'utf8')).bin.oxlint);

  const run = spawnSync(process.execPath, [oxlint, '--format', 'json', 'Fixture.tsx'], {
    cwd: directory,
    encoding: 'utf8',
  });
  const messages = JSON.parse(run.stdout)
    .diagnostics.map((diagnostic) => diagnostic.message)
    .sort();

  assert.deepEqual(messages, [
    "'Stateful' holds 3 useState calls. Maximum allowed is 2.",
    "'useMany' holds 3 useState calls. Maximum allowed is 2.",
    "Component 'Destructured' takes 4 props. Maximum allowed is 3.",
    "Component 'Named' takes 4 props. Maximum allowed is 3.",
  ]);
});
