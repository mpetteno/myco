/*
 * Reads and writes the recorded results of the plan corpus. Each record file
 * holds one case per line, so a changed result shows as one changed line.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';

/** Set UPDATE_PLAN_CORPUS=1 to record the current results instead of checking them. */
export const recording = process.env.UPDATE_PLAN_CORPUS === '1';

const path = (name) => new URL(`./plan-corpus.${name}.json`, import.meta.url);

export function readRecords(name) {
  return existsSync(path(name)) ? JSON.parse(readFileSync(path(name), 'utf8')) : {};
}

export function writeRecords(name, records) {
  const lines = Object.entries(records).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  writeFileSync(path(name), `{\n${lines.join(',\n')}\n}\n`);
}
