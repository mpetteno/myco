/*
 * Converts a catalogue export of the two older formats, 2 and 3, into one this database imports,
 * whose format number is 1 again. In a format 2 file plant_types becomes crops, every plant_type
 * column becomes crop, and so does the translations' entity. In both, a companion rule about a
 * crop and something else names the crop first, as the database orders them. It also marks, from their English names, the amendment kind of
 * the Fertilizer, Manure, Compost and Soil amendment categories and the role of the compost and
 * green manure cuttings materials, when nothing has that kind or role yet. It lists pairs of
 * values where only one is filled: the database refuses them, so fix them in the output by hand.
 *   node scripts/data/convert-catalogue.mjs <older file> <output file>
 * It exits with 1, after writing the output, when a pair needs fixing.
 * See docs/deployment.md, "Catalogue transfer".
 */

import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const kinds = { fertilizer: 'fertilizer', manure: 'manure', compost: 'compost', 'soil amendment': 'soil_amendment' };
const roles = { compost: 'compost', 'green manure cuttings': 'green_manure_cuttings' };

// Values filled together or not at all, by table: [first, second].
const pairs = {
  product_categories: [['rate_amount', 'rate_unit']],
  products: [['rate_amount', 'rate_unit']],
  plant_guidance: [['seedbed_transplant_min_days', 'seedbed_transplant_max_days']],
};

const renamed = (name) => name.replaceAll('plant_types', 'crops').replaceAll('plant_type', 'crop');
const filled = (value) => value !== null && value !== undefined;
const label = (table, row) => `${table} ${row.name ?? row.id}`;

function renameRows(table, rows) {
  return rows.map((row) => {
    const next = Object.fromEntries(Object.entries(row).map(([key, value]) => [renamed(key), value]));
    if (table === 'catalogue_translations' && typeof next.entity === 'string') next.entity = renamed(next.entity);
    return next;
  });
}

// The database orders the two sides of a companion rule by the words crop, cultivar, family.
// Before, a crop was a `plant` and came last, so a rule that names one second is turned around.
function cropFirst(rule) {
  if (!filled(rule.crop_b_id) || filled(rule.crop_a_id)) return rule;
  const turned = { ...rule };
  for (const side of ['family', 'crop', 'cultivar']) {
    turned[`${side}_a_id`] = rule[`${side}_b_id`];
    turned[`${side}_b_id`] = rule[`${side}_a_id`];
  }
  return turned;
}

// Gives each row of `table` named in `names` its value in `column`, unless it has one or another
// row does. Returns what it marked.
function mark(tables, table, column, names) {
  const rows = tables[table] ?? [];
  const used = new Set(rows.map((row) => row[column]).filter(filled));
  const marked = [];
  for (const row of rows) {
    const value =
      names[
        String(row.name ?? '')
          .trim()
          .toLowerCase()
      ];
    if (!value || filled(row[column]) || used.has(value)) continue;
    row[column] = value;
    used.add(value);
    marked.push(`${label(table, row)}: ${column} ${value}`);
  }
  return marked;
}

// The rows of `tables` where one value of a pair is filled and the other is not.
function halfFilledPairs(tables) {
  return Object.entries(pairs).flatMap(([table, columns]) =>
    (tables[table] ?? []).flatMap((row) =>
      columns
        .filter(([first, second]) => filled(row[first]) !== filled(row[second]))
        .map(([first, second]) => {
          const [given, missing] = filled(row[first]) ? [first, second] : [second, first];
          return `${label(table, row)}: ${given} without ${missing}`;
        }),
    ),
  );
}

/** Converts a parsed export of format 2 or 3. Returns the export in today's format and what it changed or found. */
export function convertCatalogue(data) {
  if (
    !data ||
    typeof data !== 'object' ||
    data.format !== 'myco-catalogue' ||
    ![2, 3].includes(data.formatVersion) ||
    !data.tables ||
    typeof data.tables !== 'object' ||
    Array.isArray(data.tables) ||
    !Object.values(data.tables).every(Array.isArray)
  ) {
    throw new Error('Only a Myco catalogue export of format 2 or 3 can be converted.');
  }
  const tables = Object.fromEntries(
    Object.entries(data.tables).map(([table, rows]) => [renamed(table), renameRows(table, rows)]),
  );
  if (tables.companion_rules) tables.companion_rules = tables.companion_rules.map(cropFirst);
  const marked = [
    ...mark(tables, 'product_categories', 'preparation_kind', kinds),
    ...mark(tables, 'mulch_types', 'role', roles),
  ];
  return { data: { ...data, formatVersion: 1, tables }, marked, halfFilled: halfFilledPairs(tables) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error('Usage: node scripts/data/convert-catalogue.mjs <older file> <output file>');
  const { data, marked, halfFilled } = convertCatalogue(JSON.parse(await readFile(input, 'utf8')));
  await writeFile(output, `${JSON.stringify(data, null, 2)}\n`);
  for (const line of marked) console.log(`Marked ${line}`);
  console.log(`Wrote ${output}`);
  if (halfFilled.length) {
    console.error(`Fill or clear both values of each pair in ${output} before importing it:`);
    for (const line of halfFilled) console.error(`  ${line}`);
    process.exitCode = 1;
  }
}
