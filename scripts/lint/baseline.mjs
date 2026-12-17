/*
 * Runs Oxlint and holds its warnings to the counts recorded in lint-baseline.json.
 * An error fails. A rule's warning count may not rise, and when it falls the
 * baseline must be recorded again (`npm run lint:baseline`), so counts only shrink.
 * Counts are per rule, not per file, so moving a file changes nothing.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BASELINE_PATH = join(ROOT, 'lint-baseline.json');
const CONFIG_PATH = join(ROOT, '.oxlintrc.json');
const OUTPUT_LIMIT_BYTES = 256 * 1024 * 1024;
const UNNAMED_RULE = '(no rule)';

/** Counts warnings per rule code, as Oxlint prints it, for example `eslint(max-depth)`. */
export function countWarnings(diagnostics) {
  const counts = {};
  for (const diagnostic of diagnostics) {
    if (diagnostic.severity !== 'warning') continue;
    const rule = diagnostic.code ?? UNNAMED_RULE;
    counts[rule] = (counts[rule] ?? 0) + 1;
  }
  return counts;
}

/** Lists the rules whose count differs from the baseline. A rule missing from either side counts as zero. */
export function compareWithBaseline(counts, baseline) {
  const rules = [...new Set([...Object.keys(counts), ...Object.keys(baseline)])].sort();
  const differences = rules
    .map((rule) => ({ rule, found: counts[rule] ?? 0, allowed: baseline[rule] ?? 0 }))
    .filter(({ found, allowed }) => found !== allowed);
  return {
    higher: differences.filter(({ found, allowed }) => found > allowed),
    lower: differences.filter(({ found, allowed }) => found < allowed),
  };
}

/**
 * Builds the baseline to record. Without an earlier baseline every count is taken.
 * With one, a count may only fall, and a rule it does not list needs `addedRules`.
 */
export function nextBaseline(counts, baseline, addedRules = []) {
  const refused = [];
  for (const [rule, found] of Object.entries(counts)) {
    if (!baseline) continue;
    if (!(rule in baseline) && !addedRules.includes(rule))
      refused.push(`${rule}: not in the baseline (${found} found)`);
    if (rule in baseline && found > baseline[rule]) refused.push(`${rule}: ${found} found, ${baseline[rule]} allowed`);
  }
  // Plain code-unit order, so the file is the same on every machine.
  const recorded = Object.fromEntries(
    Object.keys(counts)
      .sort()
      .map((rule) => [rule, counts[rule]]),
  );
  return { recorded, refused };
}

/** Reads .oxlintrc.json, which is JSON with whole-line `//` comments. */
export function readLintConfig() {
  const text = readFileSync(CONFIG_PATH, 'utf8');
  return JSON.parse(text.replaceAll(/^\s*\/\/.*$/gm, ''));
}

/**
 * Lists the rules a config sets to "warn", in its rules or in an override, by the code
 * Oxlint prints: `plugin/rule` is `plugin(rule)`, and a rule with no plugin is `eslint(rule)`.
 */
export function rulesSetToWarn(config) {
  const blocks = [config.rules ?? {}, ...(config.overrides ?? []).map((override) => override.rules ?? {})];
  const warned = blocks.flatMap((rules) =>
    Object.entries(rules)
      .filter(([, setting]) => [setting].flat()[0] === 'warn')
      .map(([name]) => {
        const [plugin, rule] = name.includes('/') ? name.split('/') : ['eslint', name];
        return `${plugin}(${rule})`;
      }),
  );
  return [...new Set(warned)].sort();
}

/**
 * One GitHub annotation per rule whose count differs from the baseline. The baseline holds
 * counts, not places, so the annotation names the rule and the job log lists the places.
 */
export function baselineAnnotations({ higher, lower }) {
  const line = ({ rule, found, allowed }, advice) =>
    `::error title=${rule}::${found} warnings, ${allowed} allowed by lint-baseline.json. ${advice}`;
  return [
    ...higher.map((difference) => line(difference, 'Fix the new ones; the job log lists every place.')),
    ...lower.map((difference) => line(difference, 'Record the lower count with: npm run lint:baseline')),
  ];
}

function runOxlint() {
  const require = createRequire(import.meta.url);
  const packagePath = require.resolve('oxlint/package.json');
  const binary = join(dirname(packagePath), JSON.parse(readFileSync(packagePath, 'utf8')).bin.oxlint);
  const run = spawnSync(process.execPath, [binary, '--format', 'json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: OUTPUT_LIMIT_BYTES,
  });
  try {
    return JSON.parse(run.stdout).diagnostics;
  } catch {
    // Not JSON: Oxlint could not start, for example because its config is invalid.
    process.stderr.write(`${run.stdout}${run.stderr}\nOxlint did not produce a report.\n`);
    process.exit(2);
  }
}

function place(diagnostic) {
  const span = diagnostic.labels?.[0]?.span;
  return span ? `${diagnostic.filename}:${span.line}:${span.column}` : diagnostic.filename;
}

function printErrors(errors) {
  for (const error of errors) {
    const rule = error.code ?? UNNAMED_RULE;
    console.error(`${place(error)}  ${rule}  ${error.message}`);
    // On GitHub the same line also becomes an annotation on the pull request.
    if (process.env.GITHUB_ACTIONS) {
      const span = error.labels?.[0]?.span;
      const position = span ? `,line=${span.line},col=${span.column}` : '';
      console.log(`::error file=${error.filename}${position},title=${rule}::${error.message.replaceAll('\n', ' ')}`);
    }
  }
}

function printRuleFindings(diagnostics, rule) {
  const perFile = new Map();
  for (const diagnostic of diagnostics) {
    if (diagnostic.severity !== 'warning' || (diagnostic.code ?? UNNAMED_RULE) !== rule) continue;
    perFile.set(diagnostic.filename, [...(perFile.get(diagnostic.filename) ?? []), diagnostic.labels?.[0]?.span.line]);
  }
  const rows = [...perFile].map(([file, lines]) => `    ${file}: line ${lines.join(', ')}`);
  for (const row of rows.sort()) console.error(row);
}

function check(diagnostics, counts) {
  if (!existsSync(BASELINE_PATH)) {
    console.error('lint-baseline.json is missing. Record it with: npm run lint:baseline');
    return 1;
  }
  const baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
  const { higher, lower } = compareWithBaseline(counts, baseline);
  for (const { rule, found, allowed } of higher) {
    console.error(`\n${rule}: ${found} warnings, ${allowed} allowed. Fix the new ones:`);
    printRuleFindings(diagnostics, rule);
  }
  if (lower.length > 0) {
    console.error('\nFewer warnings than the baseline allows. Record the lower counts with: npm run lint:baseline');
    for (const { rule, found, allowed } of lower) {
      const promote = found === 0 ? '. It is clean now: make it an error in .oxlintrc.json' : '';
      console.error(`  ${rule}: ${found} found, ${allowed} allowed${promote}`);
    }
  }
  // On GitHub a count that differs also shows on the pull request, not only in the job log.
  if (process.env.GITHUB_ACTIONS) for (const line of baselineAnnotations({ higher, lower })) console.log(line);
  if (higher.length > 0 || lower.length > 0) return 1;
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  console.log(`Lint passed: no errors, ${total} warnings held by the baseline in ${Object.keys(counts).length} rules.`);
  return 0;
}

function record(counts, addedRules) {
  const baseline = existsSync(BASELINE_PATH) ? JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) : undefined;
  const { recorded, refused } = nextBaseline(counts, baseline, addedRules);
  if (refused.length > 0) {
    console.error('The baseline can only shrink. Not recorded:');
    for (const reason of refused) console.error(`  ${reason}`);
    console.error('A rule newly set to "warn" is added with: npm run lint:baseline -- --add-rule="<rule>"');
    return 1;
  }
  writeFileSync(BASELINE_PATH, `${JSON.stringify(recorded, null, 2)}\n`);
  for (const rule of Object.keys(baseline ?? {})) {
    if (!(rule in recorded)) console.log(`${rule} is clean: make it an error in .oxlintrc.json.`);
  }
  console.log(`Recorded ${Object.keys(recorded).length} rules in lint-baseline.json.`);
  return 0;
}

function main(args) {
  const diagnostics = runOxlint();
  const errors = diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
  if (errors.length > 0) {
    printErrors(errors);
    console.error(`\n${errors.length} lint error(s).`);
    return 1;
  }
  const counts = countWarnings(diagnostics);
  if (!args.includes('--update')) return check(diagnostics, counts);
  const addedRules = args.filter((arg) => arg.startsWith('--add-rule=')).map((arg) => arg.slice('--add-rule='.length));
  return record(counts, addedRules);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
