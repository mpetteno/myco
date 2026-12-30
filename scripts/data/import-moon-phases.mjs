/*
 * Fetches the moon phase times of a range of years from the U.S. Naval Observatory and writes
 * src/domain/advice/moonPhases.json, in UTC, with the December before and the January after.
 *   node scripts/data/import-moon-phases.mjs [first-year] [last-year]   (default 2025 2035)
 * See docs/suggestions.md, "Choosing an activity date".
 */

import { writeFile } from 'node:fs/promises';

const firstYear = Number(process.argv[2] ?? 2025);
const lastYear = Number(process.argv[3] ?? 2035);

if (
  !Number.isInteger(firstYear) ||
  !Number.isInteger(lastYear) ||
  firstYear < 1701 ||
  lastYear > 2099 ||
  lastYear < firstYear
) {
  throw new Error('Choose an inclusive coverage range from 1701 to 2099.');
}

const phaseNames = {
  'New Moon': 'new',
  'First Quarter': 'firstQuarter',
  'Full Moon': 'full',
  'Last Quarter': 'lastQuarter',
};

const pad = (value) => String(value).padStart(2, '0');

async function loadYear(year) {
  const url = new URL('https://aa.usno.navy.mil/api/moon/phases/year');
  url.searchParams.set('year', year);
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`USNO returned HTTP ${response.status} for ${year}.`);
  const data = await response.json();
  if (
    data.year !== year ||
    !Array.isArray(data.phasedata) ||
    data.phasedata.length < 48 ||
    data.numphases !== data.phasedata.length
  )
    throw new Error(`Incomplete USNO phase data for ${year}.`);
  return data.phasedata.map(({ year: entryYear, month, day, time, phase }) => {
    const timestamp = `${year}-${pad(month)}-${pad(day)}T${time}Z`;
    const instant = new Date(timestamp);
    if (
      entryYear !== year ||
      !phaseNames[phase] ||
      !Number.isFinite(instant.getTime()) ||
      instant.toISOString().slice(0, 16) !== timestamp.slice(0, 16)
    ) {
      throw new Error(`Invalid USNO phase for ${year}.`);
    }
    return [timestamp, phaseNames[phase]];
  });
}

const phases = [];

for (let year = firstYear - 1; year <= lastYear + 1; year += 4) {
  const batch = Array.from({ length: Math.min(4, lastYear + 2 - year) }, (_, index) => year + index);
  for (const entries of await Promise.all(batch.map(loadYear))) phases.push(...entries);
}

const start = `${firstYear}-01-01`;
const end = `${lastYear}-12-31`;

const rows = phases.filter(
  ([timestamp]) => timestamp >= `${firstYear - 1}-12-01` && timestamp < `${lastYear + 1}-02-01`,
);

await writeFile(
  new URL('../../src/domain/advice/moonPhases.json', import.meta.url),
  `{\n  "start": "${start}",\n  "end": "${end}",\n  "phases": [\n${rows.map((row) => '    ' + JSON.stringify(row)).join(',\n')}\n  ]\n}\n`,
);
