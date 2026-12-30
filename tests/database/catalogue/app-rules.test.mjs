/*
 * Catalogue rules the app and the database each write down: the supported regions, the
 * code of a calendar, the days of a care rule, the looks of a mulch material and the fields an
 * entry can be translated in. A change on one side only fails here.
 */

import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { supportedRegions as fixtureRegions } from '../../support/fixtures/catalogue.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const app = await loadModule('tests/database/catalogue/app-rules-modules.ts', 'catalogue-app-rules');
let db, profile;

// An empty catalogue with one calendar profile; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase();
  const profile = (
    await db.query("insert into public.calendar_profiles(code,name) values ('italy','Italy') returning id")
  ).rows[0].id;
  return { db, profile };
});

beforeEach(async () => ({ db, profile } = await setup()));
afterEach(() => db.close());
after(cleanupModules);

const cover = (regionCode) =>
  db.query("insert into public.calendar_coverage(calendar_profile_id,country_code,region_code) values ($1,'IT',$2)", [
    profile,
    regionCode,
  ]);

test('the database covers exactly the regions the app supports', async () => {
  const codes = Array.from({ length: 100 }, (_, n) => `IT-${String(n).padStart(2, '0')}`);
  for (const code of codes)
    if (app.supportedRegions.includes(code)) await cover(code);
    else await rejectsWith(cover(code), '23514');
  assert.ok(
    app.supportedRegions.every((code) => codes.includes(code)),
    'every app region is an IT-nn code',
  );
});

test('the database takes exactly the calendar codes the app accepts', async () => {
  const codes = [
    'a',
    'north-italy_2',
    'a'.repeat(64),
    'a'.repeat(65),
    '',
    '1north',
    '-a',
    '_a',
    'North',
    'a b',
    'à',
    'a\n',
  ];
  for (const code of codes) {
    const write = db.query('insert into public.calendar_profiles(code,name) values ($1,$2)', [code, 'Calendar']);
    if (app.isCalendarCode(code)) await write;
    else await assert.rejects(write, JSON.stringify(code));
  }
});

test('the test catalogue lists the regions the app supports', () => {
  assert.deepEqual(fixtureRegions, [...app.supportedRegions]);
});

test('the database takes the days of a care rule up to the limits the app names', async () => {
  const family = (await db.query("insert into public.plant_families(name) values ('Solanaceae') returning id")).rows[0]
    .id;
  const add = (values) =>
    db.query(
      `insert into public.care_rules(family_id, kind, name, start_days, repeat_days, end_days, sowing_start_days,
        then_name, then_days, mulch_advice)
      select $1, r.kind, 'Care', r.start_days, r.repeat_days, r.end_days, r.sowing_start_days, r.then_name,
        r.then_days, r.mulch_advice
      from jsonb_populate_record(null::public.care_rules, $2) r`,
      [family, { kind: 'plant_work', ...values }],
    );
  const mulch = { kind: 'mulch', mulch_advice: 'advised' };
  const days = app.MAX_CARE_DAYS;
  const fields = [
    [days, (n) => ({ start_days: n })],
    [days, (n) => ({ end_days: n })],
    [days, (n) => ({ start_days: 0, then_name: 'Uncover', then_days: n })],
    [days, (n) => ({ ...mulch, sowing_start_days: n, end_days: n })],
    [app.MAX_CARE_REPEAT_DAYS, (n) => ({ repeat_days: n })],
  ];
  for (const [limit, values] of fields) {
    assert.ok(Number.isSafeInteger(limit) && limit > 0);
    await add(values(limit));
    await rejectsWith(add(values(limit + 1)), '23514');
  }
});

test('the database takes exactly the looks the app offers for a mulch material', async () => {
  const category = (
    await db.query("insert into public.mulch_categories(code,name) values ('organic','Organic mulch') returning id")
  ).rows[0].id;
  const add = (look) =>
    db.query('insert into public.mulch_types(name,category_id,look) values ($1,$2,$3)', [
      `Material ${look}`,
      category,
      look,
    ]);
  for (const look of app.mulchLooks) await add(look);
  for (const look of ['living', 'greenManure', 'wood', '']) await rejectsWith(add(look), '23514');
  const [{ definition }] = (
    await db.query(`select pg_get_constraintdef(c.oid) as definition from pg_constraint c
      where c.conrelid = 'public.mulch_types'::regclass and c.contype = 'c'
        and pg_get_constraintdef(c.oid) like '%look%'`)
  ).rows;
  assert.deepEqual(
    [...definition.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]).sort(),
    [...app.mulchLooks].sort(),
    'the table lists no look the app has no name for',
  );
});

test('the app and the database translate the same fields of each catalogue table', async () => {
  const tables = (
    await db.query("select table_name from information_schema.tables where table_schema='public' order by table_name")
  ).rows.map((row) => row.table_name);
  for (const table of tables) {
    const { fields } = (await db.query('select private.translated_fields($1) as fields', [table])).rows[0];
    assert.deepEqual(fields, app.translatableCatalogueFields[table] ?? null, table);
  }
  assert.deepEqual(
    Object.keys(app.translatableCatalogueFields).filter((entity) => !tables.includes(entity)),
    [],
    'every translatable entity is a table',
  );
});
