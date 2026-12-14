// One-off: exports the catalogue of a database that still has the schema from
// before the 202612130001 baseline, as a catalogue file the rebuilt database
// imports (Catalogue → Transfer → Import, or public.import_catalogue).
//
//   MYCO_LEGACY_DATABASE_URL=postgresql://… node scripts/db/export-legacy-catalogue.mjs [output.json]
//
// It only reads: the session is read-only and nothing is written to the
// database. The file goes to backups/, which Git ignores. Delete this script
// once production has been rebuilt; from then on the app's own export is used.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import pg from 'pg';

// Tables the new schema keeps, in its import order. ground_work_rules,
// catalogue_import_sources and catalogue_import_decisions are not carried over.
const tables = [
  'plant_families',
  'plant_types',
  'plant_cultivars',
  'product_categories',
  'products',
  'preparation_rates',
  'mulch_categories',
  'mulch_types',
  'plant_guidance',
  'plant_depths',
  'companion_rules',
  'rotation_rules',
  'calendar_profiles',
  'calendar_coverage',
  'plant_calendar_entries',
  'calendar_windows',
  'seed_mixtures',
  'seed_mixture_components',
];
// Each of these had its own <table>_translations table; the new schema has one.
const translated = [
  'plant_families',
  'plant_types',
  'plant_cultivars',
  'seed_mixtures',
  'mulch_types',
  'mulch_categories',
  'calendar_profiles',
  'plant_guidance',
  'plant_depths',
  'plant_calendar_entries',
  'companion_rules',
  'rotation_rules',
  'products',
  'product_categories',
];
// Crop references are all named plant_type now.
const renamed = {
  preparation_rates: { crop_id: 'plant_type_id' },
  companion_rules: { plant_a_id: 'plant_type_a_id', plant_b_id: 'plant_type_b_id' },
  rotation_rules: { current_plant_id: 'current_plant_type_id', previous_plant_id: 'previous_plant_type_id' },
};
// The material a green manure cut leaves behind was found by this id; it is now marked by a role.
const cuttingsMaterialId = '0aa4fce9-5b3e-45c1-8a4c-a38636dde995';

function fail(message) {
  console.error(`export-legacy-catalogue: ${message}`);
  process.exit(1);
}

const url = process.env.MYCO_LEGACY_DATABASE_URL?.trim();
if (!url) fail('Set MYCO_LEGACY_DATABASE_URL to the database that still has the old schema.');

const client = new pg.Client({ connectionString: url, application_name: 'myco-legacy-catalogue-export' });
await client.connect();
try {
  // One snapshot for every table, and no way to write by mistake.
  await client.query('begin transaction isolation level repeatable read read only');
  const present = async (name) =>
    (await client.query('select to_regclass($1) is not null as present', [`public.${name}`])).rows[0].present;
  if (!(await present('plant_types_translations'))) {
    fail(
      "This database does not have the old schema (public.plant_types_translations is missing). Use the app's own export instead.",
    );
  }
  const read = async (name) =>
    (await client.query(`select to_jsonb(t) as row from public.${name} t`)).rows.map(({ row }) => row);
  const byId = (a, b) => String(a.id).localeCompare(String(b.id));

  const output = {};
  for (const name of tables) {
    const rows = await read(name);
    for (const row of rows) {
      for (const [from, to] of Object.entries(renamed[name] ?? {})) {
        row[to] = row[from];
        delete row[from];
      }
    }
    output[name] = rows.sort(byId);
  }

  const translations = [];
  for (const entity of translated) {
    for (const row of await read(`${entity}_translations`)) translations.push({ entity, ...row });
  }
  // product_categories.italian_name was a second place for the Italian name.
  // A translation that already names the category wins, as it did in the app.
  for (const category of output.product_categories) {
    const italianName = category.italian_name?.trim();
    delete category.italian_name;
    if (!italianName) continue;
    const existing = translations.find(
      (row) => row.entity === 'product_categories' && row.entry_id === category.id && row.locale === 'it',
    );
    if (existing?.fields?.name) continue;
    if (existing) {
      existing.fields = { ...existing.fields, name: italianName };
    } else {
      translations.push({
        entity: 'product_categories',
        entry_id: category.id,
        locale: 'it',
        fields: { name: italianName },
        source_fields: { name: category.name },
        source_version: category.version,
        version: 1,
        updated_at: category.updated_at,
      });
    }
  }
  output.catalogue_translations = translations.sort(
    (a, b) =>
      a.entity.localeCompare(b.entity) ||
      String(a.entry_id).localeCompare(String(b.entry_id)) ||
      a.locale.localeCompare(b.locale),
  );

  const cuttings = output.mulch_types.find((row) => row.id === cuttingsMaterialId);
  if (cuttings) cuttings.role = 'green_manure_cuttings';
  else
    console.warn(
      'Warning: the green manure cuttings material was not found. Set mulch_types.role by hand after importing, or cuts cannot be scheduled.',
    );

  const exportedAt = new Date().toISOString();
  const file =
    process.argv[2] ??
    fileURLToPath(new URL(`../../backups/myco-catalogue-legacy-${exportedAt.slice(0, 10)}.json`, import.meta.url));
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    `${JSON.stringify({ format: 'myco-catalogue', formatVersion: 2, exportedAt, schemaVersion: null, tables: output }, null, 2)}\n`,
  );

  // Compare these with the counts the import reports.
  for (const [name, rows] of Object.entries(output)) console.log(`${name}: ${rows.length}`);
  console.log(`Wrote ${file}`);
} finally {
  await client.query('rollback').catch(() => {});
  await client.end();
}
