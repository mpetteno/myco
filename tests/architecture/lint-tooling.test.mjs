/*
 * The lint ratchet and the project's own lint rules are code like any other, so
 * they are tested: scripts/lint/baseline.mjs keeps warning counts from rising,
 * scripts/lint/react-budgets.mjs counts props and useState calls, and
 * scripts/lint/file-layout.mjs checks and fixes how a file is laid out, and
 * .githooks/pre-commit checks what is staged, in a scratch repository.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { compareWithBaseline, countWarnings, nextBaseline } from '../../scripts/lint/baseline.mjs';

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

test('the rules a config sets to warn are listed by the code Oxlint prints', async () => {
  const { rulesSetToWarn } = await import('../../scripts/lint/baseline.mjs');
  const config = {
    categories: { correctness: 'error' },
    rules: {
      'max-depth': ['warn', { max: 3 }],
      'react/refs': 'warn',
      'typescript/no-explicit-any': 'error',
      'react-budgets/max-props': ['warn', { max: 8 }],
      'no-empty': 'off',
    },
    overrides: [
      { files: ['*.ts'], rules: { 'typescript/no-unsafe-type-assertion': 'warn', 'no-console': 'error' } },
      { files: ['*.mjs'], rules: { 'max-depth': 'off', 'react/refs': 'warn' } },
    ],
  };

  assert.deepEqual(rulesSetToWarn(config), [
    'eslint(max-depth)',
    'react(refs)',
    'react-budgets(max-props)',
    'typescript(no-unsafe-type-assertion)',
  ]);
});

test('the recorded baseline lists exactly the rules .oxlintrc.json sets to warn', async () => {
  const { readLintConfig, rulesSetToWarn } = await import('../../scripts/lint/baseline.mjs');
  const config = readLintConfig();
  const baseline = JSON.parse(readFileSync('lint-baseline.json', 'utf8'));

  assert.deepEqual(
    Object.keys(baseline).sort(),
    rulesSetToWarn(config),
    'A rule set to "warn" has its count in lint-baseline.json (npm run lint:baseline -- --add-rule="<rule>"), and a rule with no count is an error.',
  );
  // A whole category as warnings would be counted under rules nobody chose.
  assert.deepEqual(
    Object.entries(config.categories).filter(([, level]) => level === 'warn'),
    [],
  );
});

test('a count that differs from the baseline becomes one GitHub annotation per rule', async () => {
  const { baselineAnnotations } = await import('../../scripts/lint/baseline.mjs');

  const lines = baselineAnnotations({
    higher: [{ rule: 'eslint(max-depth)', found: 3, allowed: 2 }],
    lower: [{ rule: 'react(refs)', found: 0, allowed: 1 }],
  });

  assert.deepEqual(lines, [
    '::error title=eslint(max-depth)::3 warnings, 2 allowed by lint-baseline.json. Fix the new ones; the job log lists every place.',
    '::error title=react(refs)::0 warnings, 1 allowed by lint-baseline.json. Record the lower count with: npm run lint:baseline',
  ]);
});

test('state worked out in an effect is a lint error', async (t) => {
  const { readLintConfig } = await import('../../scripts/lint/baseline.mjs');
  const rule = 'react/no-deriving-state-in-effects';
  const directory = mkdtempSync(join(tmpdir(), 'myco-lint-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  // The rule at the level the repository gives it, alone, so that the fixture needs no project.
  writeFileSync(
    join(directory, '.oxlintrc.json'),
    JSON.stringify({
      plugins: ['react'],
      categories: { correctness: 'off' },
      rules: { [rule]: readLintConfig().rules[rule] ?? 'off' },
    }),
  );
  writeFileSync(
    join(directory, 'FullName.tsx'),
    `import { useEffect, useState } from 'react';
export function FullName({ first, last }: { first: string; last: string }) {
  const [full, setFull] = useState('');
  useEffect(() => {
    setFull(first + ' ' + last);
  }, [first, last]);
  return full;
}
`,
  );
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve('oxlint/package.json');
  const oxlint = join(dirname(packagePath), JSON.parse(readFileSync(packagePath, 'utf8')).bin.oxlint);

  const run = spawnSync(process.execPath, [oxlint, '--format', 'json', 'FullName.tsx'], {
    cwd: directory,
    encoding: 'utf8',
  });
  const found = JSON.parse(run.stdout).diagnostics.map((diagnostic) => `${diagnostic.severity} ${diagnostic.code}`);

  assert.deepEqual(found, ['error react(no-deriving-state-in-effects)']);
});

test('the budget rules count props and useState calls of components and hooks', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'myco-lint-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const plugin = fileURLToPath(new URL('../../scripts/lint/react-budgets.mjs', import.meta.url));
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
    "The props of component 'Elsewhere' cannot be counted: Imported is not a type the budget reads. Write the props as a type of the app.",
  ]);
});

// Runs the budget rules given on `files` in a folder of their own: what they report, as `file: message`.
function runBudgets(t, rules, files) {
  const directory = mkdtempSync(join(tmpdir(), 'myco-lint-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const plugin = fileURLToPath(new URL('../../scripts/lint/react-budgets.mjs', import.meta.url));
  writeFileSync(
    join(directory, '.oxlintrc.json'),
    JSON.stringify({ plugins: [], jsPlugins: [plugin], categories: { correctness: 'off' }, rules }),
  );
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, name)), { recursive: true });
    writeFileSync(join(directory, name), text);
  }
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve('oxlint/package.json');
  const oxlint = join(dirname(packagePath), JSON.parse(readFileSync(packagePath, 'utf8')).bin.oxlint);
  const run = spawnSync(process.execPath, [oxlint, '--format', 'json', '.'], { cwd: directory, encoding: 'utf8' });
  return JSON.parse(run.stdout)
    .diagnostics.map((diagnostic) => `${diagnostic.filename}: ${diagnostic.message}`)
    .sort();
}

test('the props budget reads a props type from another file, behind a rest element and inside an inline object', (t) => {
  const reported = runBudgets(
    t,
    { 'react-budgets/max-props': ['warn', { max: 3 }] },
    {
      'src/types/panel.ts': [
        'export type WideProps = { a: string; b: string; c: string; d: string; e: string };',
        "export type TrimmedProps = Omit<WideProps, 'd' | 'e'>;",
        '',
      ].join('\n'),
      'src/components/Panel.tsx': [
        "import type { ComponentProps } from 'react';",
        "import type { TrimmedProps, WideProps } from '@/types/panel';",
        "import type { WideProps as Nearby } from '../types/panel';",
        "import { Field } from './Field';",
        '',
        'type Four = { a?: string; b?: string; c?: string; d?: string };',
        '',
        'export function Imported(props: WideProps) { return props.a; }',
        'export function Relative(props: Nearby) { return props.a; }',
        'export function Trimmed(props: TrimmedProps) { return props.a; }',
        'export function Rest({ a, ...rest }: Four) { return a ?? rest.b; }',
        'export function Grouped({ a, look }: { a: string; look: { b: string; c: string; d: string } }) { return a + look.b; }',
        'export function Defaulted({ a }: Four = {}) { return a; }',
        'export function Wrapped(props: ComponentProps<typeof Imported>) { return props.a; }',
        "export function Labelled(props: Omit<ComponentProps<typeof Field>, 'label'>) { return props.id; }",
        '',
      ].join('\n'),
      // A kit control passes a browser element's own attributes through: only what it adds is counted.
      'src/components/Field.tsx': [
        "import type { ComponentProps } from 'react';",
        '',
        "type FieldProps = ComponentProps<'input'> & { id: string; label: string; unit?: string };",
        '',
        'export function Field({ id, label, unit, ...props }: FieldProps) { return <input {...props} id={id} title={label + unit} />; }',
        "export function Note(props: Omit<ComponentPropsWithoutRef<'p'>, 'className'>) { return <p {...props} />; }",
        '',
      ].join('\n'),
      // A type the rule cannot read is refused, so that nothing passes uncounted.
      'src/components/Unread.tsx': [
        "import type { Outside } from 'some-package';",
        '',
        'export function Packaged(props: Outside) { return props; }',
        'export function Missing(props: Nowhere) { return props; }',
        'export function Mapped(props: Record<string, string>) { return props; }',
        'export function Untyped(props) { return props; }',
        '',
      ].join('\n'),
    },
  );

  assert.deepEqual(reported, [
    "src/components/Panel.tsx: Component 'Defaulted' takes 4 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Grouped' takes 4 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Imported' takes 5 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Relative' takes 5 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Rest' takes 4 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Wrapped' takes 5 props. Maximum allowed is 3.",
    "src/components/Unread.tsx: The props of component 'Mapped' cannot be counted: Record<…> is not a type the budget reads. Write the props as a type of the app.",
    "src/components/Unread.tsx: The props of component 'Missing' cannot be counted: Nowhere is not a type the budget reads. Write the props as a type of the app.",
    "src/components/Unread.tsx: The props of component 'Packaged' cannot be counted: Outside is not a type the budget reads. Write the props as a type of the app.",
  ]);
});

test(
  'the props budget reads a file that exports a whole module under a name',
  { todo: 'red: the lint run stops (Stage 9)' },
  (t) => {
    const reported = runBudgets(
      t,
      { 'react-budgets/max-props': ['warn', { max: 1 }] },
      {
        'src/utils/sizes.ts': 'export const small = 1;\n',
        'src/components/Panel.tsx': [
          "export * as sizes from '../utils/sizes';",
          "export * from '../utils/sizes';",
          '',
          'type PanelProps = { a: string; b: string };',
          '',
          'export function Panel({ a, b }: PanelProps) { return a + b; }',
          '',
        ].join('\n'),
      },
    );
    assert.deepEqual(reported, ["src/components/Panel.tsx: Component 'Panel' takes 2 props. Maximum allowed is 1."]);
  },
);

test('the props budget reads props that come in alternatives as the names of every branch', (t) => {
  const reported = runBudgets(
    t,
    { 'react-budgets/max-props': ['warn', { max: 3 }] },
    {
      'src/components/Choice.tsx': [
        'type Pair = { values: string[]; onChoose: (value: string) => void } | { values?: never; onChoose?: never };',
        'type Branched = { a: string; b: string } & ({ c: string; d: string } | { e: string });',
        '',
        'export function Paired(props: Pair & { id: string }) { return props.id; }',
        'export function Wide(props: Branched) { return props.a; }',
        '',
      ].join('\n'),
    },
  );
  assert.deepEqual(reported, ["src/components/Choice.tsx: Component 'Wide' takes 5 props. Maximum allowed is 3."]);
});

test('the props budget counts a component wrapped in memo or forwardRef, or typed on its variable', (t) => {
  const reported = runBudgets(
    t,
    { 'react-budgets/max-props': ['warn', { max: 3 }] },
    {
      'src/components/Panel.tsx': [
        "import { forwardRef, memo } from 'react';",
        "import type { FC } from 'react';",
        '',
        'type Wide = { a: string; b: string; c: string; d: string; e: string; f: string };',
        '',
        'export const Panel: FC<Wide> = (props) => props.a;',
        'export const Row = memo((props: Wide) => props.a);',
        'export const Cell = React.memo(function CellInner(props: Wide) { return props.a; });',
        'export const Field = forwardRef((props: Wide, ref) => props.a);',
        'export const Typed: React.FunctionComponent<Wide> = memo((props) => props.a);',
        '',
      ].join('\n'),
    },
  );
  assert.deepEqual(reported, [
    "src/components/Panel.tsx: Component 'CellInner' takes 6 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Field' takes 6 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Panel' takes 6 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Row' takes 6 props. Maximum allowed is 3.",
    "src/components/Panel.tsx: Component 'Typed' takes 6 props. Maximum allowed is 3.",
  ]);
});

test('a prop passed as an object built on the spot is counted', (t) => {
  const reported = runBudgets(
    t,
    { 'react-budgets/no-object-literal-props': 'warn' },
    {
      'Page.tsx': [
        'export function Page({ handlers, theme }) {',
        '  return (',
        '    <Theme.Provider value={{ theme }}>',
        '      <Panel handlers={{ open: handlers.open }} look={handlers} style={{ top: 0 }} />',
        '      <div style={{ top: 0 }} data-look={{ a: 1 }} />',
        '    </Theme.Provider>',
        '  );',
        '}',
        '',
      ].join('\n'),
    },
  );

  assert.deepEqual(reported, [
    "Page.tsx: 'handlers' of Panel is an object built on the spot. Pass each value as a prop of its own.",
    "Page.tsx: 'value' of Theme.Provider is an object built on the spot. Pass each value as a prop of its own.",
  ]);
});

test('only a component or a hook may be longer than a plain function', (t) => {
  const statements = (count) => Array.from({ length: count }, (_, row) => `  const value${row} = ${row};`);
  const reported = runBudgets(
    t,
    { 'react-budgets/max-function-lines': ['warn', { max: 50 }] },
    {
      'Panel.tsx': [
        'export function Panel({ rows }) {',
        '  function describe(row) {',
        ...statements(52),
        '    return row;',
        '  }',
        // 60 lines as written, 44 once the blank lines and the comments are left out.
        '  const padded = () => {',
        ...statements(42),
        ...Array.from({ length: 8 }, () => ['', '    // A comment on a line of its own.']).flat(),
        '  };',
        '  return rows.map((row) => {',
        ...statements(52),
        '    return describe(row) + padded();',
        '  });',
        '}',
        '',
        'function total(value) {',
        ...statements(52),
        '  return value;',
        '}',
        '',
        'export function usePanel() {',
        ...statements(57),
        '  return total(1);',
        '}',
        '',
      ].join('\n'),
    },
  );

  assert.deepEqual(reported, [
    "Panel.tsx: Function 'describe' has 55 lines. Maximum allowed is 50: only a component or a hook may be longer.",
    "Panel.tsx: Function 'total' has 55 lines. Maximum allowed is 50: only a component or a hook may be longer.",
    'Panel.tsx: This function has 55 lines. Maximum allowed is 50: only a component or a hook may be longer.',
  ]);
});

test('a component file exports one component named like the file, and keeps only small private helpers', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'myco-lint-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const plugin = fileURLToPath(new URL('../../scripts/lint/react-budgets.mjs', import.meta.url));
  writeFileSync(
    join(directory, '.oxlintrc.json'),
    JSON.stringify({
      plugins: [],
      jsPlugins: [plugin],
      categories: { correctness: 'off' },
      rules: { 'react-budgets/component-file': ['warn', { maxHelperLines: 3 }] },
    }),
  );
  writeFileSync(
    join(directory, 'Panel.tsx'),
    `export function Panel() { return <Small />; }
export function Other() { return null; }
function Small() { return null; }
function Large() {
  const a = 1;
  return a;
}
export const Arrow = () => null;
export const panelId = 'panel';
`,
  );
  writeFileSync(join(directory, 'Misnamed.tsx'), 'export function Thing() { return null; }\n');
  writeFileSync(
    join(directory, 'Row.tsx'),
    `import { memo } from 'react';
export const Row = memo(() => null);
export const Cell = memo(function CellInner() { return null; });
function Small() { return null; }
function Other() { return null; }
export { Small, Other as Renamed };
`,
  );
  writeFileSync(join(directory, 'logic.ts'), 'export function Thing() { return null; }\nexport function Other() {}\n');
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve('oxlint/package.json');
  const oxlint = join(dirname(packagePath), JSON.parse(readFileSync(packagePath, 'utf8')).bin.oxlint);

  const run = spawnSync(process.execPath, [oxlint, '--format', 'json', '.'], { cwd: directory, encoding: 'utf8' });
  const messages = JSON.parse(run.stdout)
    .diagnostics.map((diagnostic) => `${diagnostic.filename}: ${diagnostic.message}`)
    .sort();

  assert.deepEqual(messages, [
    "Misnamed.tsx: Move 'Thing' to Thing.tsx: a file exports one component, named like the file.",
    "Panel.tsx: Move 'Arrow' to Arrow.tsx: a file exports one component, named like the file.",
    "Panel.tsx: Move 'Large' to a file of its own: it has 4 lines, and a component that shares a file has at most 3.",
    "Panel.tsx: Move 'Other' to Other.tsx: a file exports one component, named like the file.",
    "Row.tsx: Move 'Cell' to Cell.tsx: a file exports one component, named like the file.",
    "Row.tsx: Move 'Renamed' to Renamed.tsx: a file exports one component, named like the file.",
    "Row.tsx: Move 'Small' to Small.tsx: a file exports one component, named like the file.",
  ]);
});

// Runs the file layout rules on `files` in a folder of their own: what they report, and each file once fixed.
function runFileLayout(t, files) {
  const directory = mkdtempSync(join(tmpdir(), 'myco-lint-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const plugin = fileURLToPath(new URL('../../scripts/lint/file-layout.mjs', import.meta.url));
  const rules = ['header-comment', 'doc-comment', 'blank-lines', 'file-order', 'hook-order'];
  writeFileSync(
    join(directory, '.oxlintrc.json'),
    JSON.stringify({
      plugins: [],
      jsPlugins: [plugin],
      categories: { correctness: 'off' },
      rules: Object.fromEntries(rules.map((rule) => [`file-layout/${rule}`, 'warn'])),
    }),
  );
  for (const [name, text] of Object.entries(files)) writeFileSync(join(directory, name), text);
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve('oxlint/package.json');
  const oxlint = join(dirname(packagePath), JSON.parse(readFileSync(packagePath, 'utf8')).bin.oxlint);
  const lint = (...options) =>
    spawnSync(process.execPath, [oxlint, ...options, ...Object.keys(files)], { cwd: directory, encoding: 'utf8' });
  const reported = JSON.parse(lint('--format', 'json').stdout)
    .diagnostics.map((diagnostic) => `${diagnostic.filename}:${diagnostic.labels[0].span.line} ${diagnostic.message}`)
    .sort();
  // Oxlint applies fixes that touch the same text in later runs, as the repository needed two.
  for (let run = 0; run < 3; run++) lint('--fix');
  const fixed = Object.fromEntries(
    Object.keys(files).map((name) => [name, readFileSync(join(directory, name), 'utf8')]),
  );
  return { reported, fixed };
}

test('the file layout rules fix the header, the comment style and the blank lines', (t) => {
  const { reported, fixed } = runFileLayout(t, {
    'rows.ts': [
      '// The rows of a plan.',
      '// One line each.',
      "import { a } from './a';",
      '/** A private limit. */',
      'const LIMIT = 2;',
      'const OTHER = 3;',
      '// The rows, as saved.',
      'export function rows(): number {',
      '  return LIMIT + OTHER;',
      '}',
      'export type Row = {',
      '  // The title of the fields below, left as it is.',
      '  id: string;',
      '};',
      '',
    ].join('\n'),
  });

  assert.deepEqual(
    reported,
    [
      'rows.ts:1 Write the file header as one /* … */ block.',
      'rows.ts:11 Declare constants and types above the functions.',
      'rows.ts:4 Hover shows no comment here: write it with //.',
      'rows.ts:7 Write the comment of an export as /** … */, so that hover shows it.',
      'rows.ts:8 Leave a blank line between top-level declarations.',
      'rows.ts:11 Leave a blank line between top-level declarations.',
      'rows.ts:3 Leave a blank line between top-level declarations.',
      'rows.ts:5 Leave a blank line between top-level declarations.',
    ].sort(),
  );
  assert.equal(
    fixed['rows.ts'],
    [
      '/*',
      ' * The rows of a plan.',
      ' * One line each.',
      ' */',
      '',
      "import { a } from './a';",
      '',
      '// A private limit.',
      'const LIMIT = 2;',
      'const OTHER = 3;',
      '',
      '/** The rows, as saved. */',
      'export function rows(): number {',
      '  return LIMIT + OTHER;',
      '}',
      '',
      'export type Row = {',
      '  // The title of the fields below, left as it is.',
      '  id: string;',
      '};',
      '',
    ].join('\n'),
  );
});

test('the order rules want exports above helpers and hooks in the order state, memos, effects', (t) => {
  const { reported } = runFileLayout(t, {
    'Panel.tsx': [
      "import { useEffect, useMemo, useState } from 'react';",
      '',
      'function label() {',
      "  return 'a';",
      '}',
      '',
      'export function Panel() {',
      '  useEffect(() => {}, []);',
      '  const value = useMemo(() => label(), []);',
      '  const [open] = useState(false);',
      '  const theme = useTheme();',
      '  return open ? value + theme : null;',
      '}',
      '',
    ].join('\n'),
  });

  assert.deepEqual(reported, [
    'Panel.tsx:10 Call useState above the effects: state and refs, then memos, then effects.',
    'Panel.tsx:11 Call useTheme above the effects.',
    'Panel.tsx:7 Put the exports above the private helpers.',
    'Panel.tsx:9 Call useMemo above the effects: state and refs, then memos, then effects.',
  ]);
});

test('the hook order rule reads a hook called in a condition, a later declarator, an assignment or a return', (t) => {
  const { reported } = runFileLayout(t, {
    'Panel.tsx': [
      "import { useEffect, useState } from 'react';",
      '',
      'export function Panel({ open }: { open: boolean }) {',
      '  const [count, setCount] = useState(0);',
      '  useEffect(() => {}, []);',
      '  if (useChanged([open])) setCount(0);',
      '  const label = String(count),',
      '    theme = useTheme();',
      '  let id = label;',
      '  id = useScopedId(id);',
      '  const text = describe(useLocale(), theme);',
      '  const save = () => useNothing();',
      '  return useShown(id + text) ? save : null;',
      '}',
      '',
      'export function useEarly(open: boolean) {',
      '  if (useChanged([open])) return useEffect(() => {}, []);',
      '  return undefined;',
      '}',
      '',
    ].join('\n'),
  });

  assert.deepEqual(reported, [
    'Panel.tsx:10 Call useScopedId above the effects.',
    'Panel.tsx:11 Call useLocale above the effects.',
    'Panel.tsx:13 Call useShown above the effects.',
    'Panel.tsx:6 Call useChanged above the effects.',
    'Panel.tsx:7 Call useTheme above the effects.',
  ]);
});

test('the pre-commit hook checks the staged copy of a partly staged file, not the one on disk', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'myco-hook-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  // A repository of its own, with no global or system git settings, the project's hook and tools.
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => spawnSync('git', args, { cwd: directory, encoding: 'utf8', env });
  git('init', '-q');
  git('config', 'user.name', 'Hook test');
  git('config', 'user.email', 'hook@example.test');
  git('config', 'core.hooksPath', '.githooks');
  mkdirSync(join(directory, '.githooks'));
  cpSync('.githooks/pre-commit', join(directory, '.githooks/pre-commit'));
  symlinkSync(join(process.cwd(), 'node_modules'), join(directory, 'node_modules'));
  writeFileSync(join(directory, '.oxfmtrc.json'), '{ "singleQuote": true }\n');
  writeFileSync(join(directory, '.oxlintrc.json'), '{}\n');
  writeFileSync(join(directory, '.gitignore'), 'node_modules\n');
  const formatted = "export const a = { b: 1 };\nexport const c = 'd';\n";
  const unformatted = "export const a = {b:1}\nexport const c = 'd';\n";
  writeFileSync(join(directory, 'a.ts'), formatted);
  git('add', '.');
  assert.equal(git('commit', '-q', '-m', 'start').status, 0);

  // Unformatted code staged, then fixed on disk only: the commit would carry the unformatted copy.
  writeFileSync(join(directory, 'a.ts'), unformatted.replace("'d'", "'e'"));
  git('add', 'a.ts');
  writeFileSync(join(directory, 'a.ts'), formatted.replace("'d'", "'f'"));
  const refused = git('commit', '-q', '-m', 'unformatted staged');
  assert.notEqual(refused.status, 0, 'a commit of unformatted staged code is refused');

  // Formatted code staged, with unformatted changes left on disk: the commit is fine.
  writeFileSync(join(directory, 'a.ts'), formatted.replace("'d'", "'e'"));
  git('add', 'a.ts');
  writeFileSync(join(directory, 'a.ts'), unformatted.replace("'d'", "'f'"));
  const accepted = git('commit', '-q', '-m', 'formatted staged');
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.equal(git('show', 'HEAD:a.ts').stdout, formatted.replace("'d'", "'e'"));
});
