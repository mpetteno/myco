import { installStorageFixture } from '../gardens/storage-fixture.mjs';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
const admin = '11111111-1111-4111-8111-111111111111', reader = '22222222-2222-4222-8222-222222222222';
let family, crop, seededCrop, seededGuidance, sourceVersion, beforeRows;
async function asUser(id) { await db.exec('reset role; set role authenticated'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]); }
const rejected = (promise, code) => assert.rejects(promise, error => error.code === code);
async function canonical() { return (await db.query(`select jsonb_build_object('families',(select jsonb_agg(to_jsonb(t) order by id) from public.plant_families t),'plants',(select jsonb_agg(to_jsonb(t) order by id) from public.plant_types t),'gardens',(select jsonb_agg(to_jsonb(t) order by id) from public.gardens t)) data`)).rows[0].data; }
const save = (language, fields, version = 0, source = sourceVersion, entity = 'plant_types') => db.query('select public.myco_save_catalogue_translation($1,$2,$3,$4,$5,$6) saved', [entity, crop, language, source, version, fields]);
before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
    insert into auth.users(id) values('${admin}'),('${reader}');`);
  await installStorageFixture(db);
  for (const file of (await readdir('supabase/migrations')).sort()) {
    if (file.includes('038_')) {
      await db.query('insert into public.catalogue_administrators(user_id) values($1)', [admin]);
      family = (await db.query("insert into public.plant_families(name) values('Translation fixture family') returning id")).rows[0].id;
      crop = (await db.query("insert into public.plant_types(name,notes,family_id,plant_spacing_cm,row_spacing_cm) values('Translation fixture crop','Original note',$1,30,40) returning id", [family])).rows[0].id;
      seededCrop = (await db.query("insert into public.plant_types(name,family_id) values('Tomato',$1) returning id", [family])).rows[0].id;
      seededGuidance = (await db.query("insert into public.plant_guidance(plant_type_id,watering_notes) values($1,'Frequent, no standing water') returning id", [seededCrop])).rows[0].id;
      sourceVersion = Number((await db.query('select version from public.plant_types where id=$1', [crop])).rows[0].version);
      await db.query("insert into public.gardens(owner_id,name,width_cm,length_cm,beds,location) values($1,'Original garden',300,300,$2,'{\"countryCode\":\"IT\",\"regionCode\":\"IT-25\",\"enteredLocation\":\"Lombardia\",\"displayName\":\"Lombardia, Italia\"}')", [reader, [{id:'33333333-3333-4333-8333-333333333333',name:'Original bed',xCm:0,yCm:0,widthCm:100,lengthCm:200,areaPlan:{version:6,respectAreaSpacing:false,areas:[{id:'44444444-4444-4444-8444-444444444444',name:'',kind:'rows',purpose:'crop',mulch:[],xCm:0,yCm:0,widthCm:100,lengthCm:200,rowDirection:'length',rowCount:2,rowSpacingCm:40,pattern:{kind:'single',plant:{id:crop,name:'Translation fixture crop',familyId:family,familyName:'Translation fixture family',typeVersion:sourceVersion,familyVersion:1,plantSpacingCm:30,rowSpacingCm:40,borderDistanceCm:15},plantSpacingCm:30}}]}}]]);
      beforeRows = await canonical();
    }
    await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    if (file.includes('047_')) beforeRows.plants = beforeRows.plants.map(plant => ({ ...plant, moon_preference: 'any' }));
    if (file.includes('048_')) {
      const { updated_at } = (await canonical()).plants.find(plant => plant.id === seededCrop);
      beforeRows.plants = beforeRows.plants.map(plant => plant.id === seededCrop
        ? { ...plant, updated_at, version: plant.version + 1 } : plant);
    }
    if (file.includes('062_')) {
      const { updated_at, version } = (await canonical()).plants.find(plant => plant.id === seededCrop);
      beforeRows.plants = beforeRows.plants.map(plant => plant.id === seededCrop
        ? { ...plant, updated_at, version, moon_preference: 'waxing', plant_spacing_cm: 50, row_spacing_cm: 80 } : plant);
    }
  }
});
after(() => db.close());

test('translation migrations preserve existing entries, revisions and complete saved plans', async () => {
  assert.deepEqual(await canonical(), beforeRows);
  const tables = (await db.query("select tablename from pg_tables where schemaname='public' and tablename like '%_translations' order by tablename")).rows;
  assert.equal(tables.length, 14);
  await asUser(reader);
  const entries = (await db.query('select * from public.catalogue_translation_entries where entry_id=$1', [crop])).rows;
  assert.equal(entries[0].source.name, 'Translation fixture crop');
  assert.equal(entries[0].source_version, sourceVersion);
  const seeded = (await db.query("select entry_id,fields,source_fields from public.catalogue_translations where locale='it' and entry_id in ($1,$2) order by entity", [seededCrop,seededGuidance])).rows;
  assert.equal(seeded.find(row=>row.entry_id===seededCrop).fields.name, 'Pomodoro');
  assert.equal(seeded.find(row=>row.entry_id===seededGuidance).fields.watering_notes, 'Frequente, senza ristagni');
  assert.equal(seeded.find(row=>row.entry_id===seededCrop).source_fields.name, 'Tomato');
  const guidance = (await db.query(`select watering_notes, seedbed_transplant_min_days, seedbed_transplant_max_days
    from public.plant_guidance where id=$1`, [seededGuidance])).rows[0];
  assert.deepEqual(guidance, { watering_notes: 'Frequent, no standing water', seedbed_transplant_min_days: 42, seedbed_transplant_max_days: 56 });
});

test('readers can browse translations while only administrators can write through guarded RPCs', async () => {
  await asUser(reader); await db.query('select * from public.catalogue_translations');
  await rejected(save('it', {name:'Coltura di prova'}), '42501');
  await rejected(db.query("insert into public.plant_types_translations(entry_id,locale,fields,source_version,source_fields) values($1,'it','{}',1,'{}')", [crop]), '42501');
  await asUser(admin);
  const row = (await save('it', {name:'Coltura di prova',notes:'Nota italiana'})).rows[0].saved;
  assert.equal(row.version, 1); assert.equal(row.source_version, sourceVersion);
  assert.equal(row.fields.name, 'Coltura di prova');
  await rejected(db.query("update public.plant_types_translations set version=99 where entry_id=$1", [crop]), '42501');
  await rejected(db.query('delete from public.plant_types_translations where entry_id=$1', [crop]), '42501');
  await db.exec('reset role'); assert.deepEqual(await canonical(), beforeRows);
  await asUser(reader);
  assert.equal((await db.query("select fields->>'name' name from public.catalogue_translations where entry_id=$1 and locale='it'", [crop])).rows[0].name, 'Coltura di prova');
});

test('anonymous access is denied for views, tables and both save RPCs', async () => {
  await db.exec('reset role; set role anon');
  for (const table of ['catalogue_translation_entries','catalogue_translations','plant_types_translations']) await rejected(db.query(`select * from public.${table}`), '42501');
  await rejected(save('it', {}), '42501');
  await rejected(db.query("select public.myco_save_catalogue_translations('plant_types',$1,$2,'[]')", [crop, sourceVersion]), '42501');
});

test('translation and source revisions reject stale writers without overwriting other languages', async () => {
  await asUser(admin);
  await rejected(save('it', {name:'Stale'}, 0), '40001');
  const english = (await save('en', {name:'Custom English'})).rows[0].saved;
  assert.equal(english.version, 1);
  const italian = (await save('it', {name:null,notes:''}, 1)).rows[0].saved;
  assert.equal(italian.version, 2); assert.deepEqual(italian.fields, {name:null,notes:''});
  await rejected(save('it', {name:'Wrong source'}, 2, sourceVersion + 1), '40001');
  assert.equal((await db.query("select fields->>'name' name from public.plant_types_translations where entry_id=$1 and locale='en'", [crop])).rows[0].name, 'Custom English');
});

test('two-language saves are atomic and duplicate languages, unsupported fields and invalid text are rejected', async () => {
  await asUser(admin);
  const batch = changes => db.query('select public.myco_save_catalogue_translations($1,$2,$3,$4) saved', ['plant_types',crop,sourceVersion,JSON.stringify(changes)]);
  await rejected(batch([{locale:'en',expected_version:1,fields:{name:'Must roll back'}},{locale:'it',expected_version:1,fields:{name:'Stale'}}]), '40001');
  assert.equal((await db.query("select fields->>'name' name from public.plant_types_translations where entry_id=$1 and locale='en'", [crop])).rows[0].name, 'Custom English');
  await rejected(batch([{locale:'en',expected_version:1,fields:{}},{locale:'en',expected_version:1,fields:{}}]), '22023');
  for (const fields of [{name:''},{name:'x'.repeat(101)},{notes:'x'.repeat(2001)},{notes:55},{plant_spacing_cm:50},{scientific_name:'Translated'},{name:[]}]) await rejected(save('it', fields, 2), '23514');
  await rejected(save('fr', {}, 2), '22023');
  await rejected(save('it', {}, 2, sourceVersion, 'plant_types; drop table public.gardens'), '22023');
  const result = (await batch([{locale:'en',expected_version:1,fields:{name:'English revised'}},{locale:'it',expected_version:2,fields:{name:'Italiano rivisto'}}])).rows[0].saved;
  assert.deepEqual(result.map(row => row.locale), ['en','it']);
  await db.exec('reset role'); assert.deepEqual(await canonical(), beforeRows);
});

test('translation foreign keys cascade with catalogue removal and do not attach to missing entries', async () => {
  await db.exec('reset role');
  const id = (await db.query("insert into public.plant_types(name,family_id) values('Removed translation fixture',$1) returning id", [family])).rows[0].id;
  await db.query("insert into public.plant_types_translations(entry_id,locale,fields,source_version,source_fields) values($1,'it','{\"name\":\"Da rimuovere\"}',1,'{\"name\":\"Removed translation fixture\"}')", [id]);
  await db.query('delete from public.plant_types where id=$1', [id]);
  assert.equal((await db.query('select * from public.plant_types_translations where entry_id=$1', [id])).rows.length, 0);
  await rejected(db.query("insert into public.plant_types_translations(entry_id,locale,fields,source_version,source_fields) values($1,'it','{}',1,'{}')", [id]), '23503');
});


test('reapplying the content seed preserves administrator translations and their revisions', async () => {
  await db.exec('reset role');
  const translations = async () => (await db.query('select * from public.catalogue_translations order by entity,entry_id,locale')).rows;
  const before = await translations(), source = await canonical();
  await db.exec(await readFile('supabase/migrations/202611240039_italian_catalogue_content.sql', 'utf8'));
  assert.deepEqual(await translations(), before);
  assert.deepEqual(await canonical(), source);
});

test('calendar note backfill covers both locales and preserves existing translations and source entries', async () => {
  await db.exec('reset role');
  const notes = [
    ['transplant', 'plant', 'Transplant after the last frost, once temperatures are consistently warm.', 'Trapiantare dopo l’ultima gelata, quando le temperature si mantengono miti.'],
    ['direct_sowing', 'seed', 'Sow outdoors once the soil has warmed and frost risk has passed.', 'Seminare all’aperto quando il terreno si è riscaldato e il rischio di gelate è passato.'],
    ['seedbed_sowing', 'seed', 'Start in a heated seedbed.', 'Seminare in un semenzaio riscaldato.'],
    ['transplant', 'seed', 'For the spring-sown crop, transplant about six weeks after sowing.', 'Per la coltura seminata in primavera, trapiantare circa sei settimane dopo la semina.'],
    ['transplant', 'crown', 'Timing depends on the variety and planting stock.', 'Il periodo di trapianto dipende dalla varietà e dal materiale di propagazione.'],
    ['seedbed_sowing', 'plant', 'Sow under cover when starting from seed.', 'Se si parte dal seme, seminare al riparo.'],
  ];
  const profile = (await db.query("insert into public.calendar_profiles(name,code) values('Calendar note fixture','calendar-note-fixture') returning id")).rows[0].id;
  const entries = [];
  for (const [activity, method, source, italian] of notes) {
    const { rows: [entry] } = await db.query(
      'insert into public.plant_calendar_entries(plant_type_id, calendar_profile_id, activity, planting_method, notes) values($1,$2,$3,$4,$5) returning id, version, notes',
      [crop, profile, activity, method, source],
    );
    entries.push({ ...entry, italian });
  }
  const [custom] = entries;
  const customNote = 'Traduzione personalizzata.';
  await db.query(`insert into public.plant_calendar_entries_translations(entry_id,locale,fields,source_fields,source_version,version)
    values($1,'it',$2,$3,$4,3)`, [custom.id, { notes: customNote }, { notes: custom.notes }, custom.version]);
  const migration = await readFile('supabase/migrations/202611240081_italian_calendar_notes.sql', 'utf8');
  await db.exec(migration);
  await db.exec(migration);
  await asUser(reader);
  for (const entry of entries) {
    const { rows } = await db.query(`select locale, fields, source_fields, source_version, version
      from public.catalogue_translations where entity='plant_calendar_entries' and entry_id=$1 order by locale`, [entry.id]);
    assert.deepEqual(rows, [
      { locale: 'en', fields: { notes: entry.notes }, source_fields: { notes: entry.notes }, source_version: entry.version, version: 1 },
      { locale: 'it', fields: { notes: entry === custom ? customNote : entry.italian }, source_fields: { notes: entry.notes }, source_version: entry.version, version: entry === custom ? 3 : 1 },
    ]);
    const result = await db.query('select notes, version from public.plant_calendar_entries where id=$1', [entry.id]);
    assert.deepEqual(result.rows[0], { notes: entry.notes, version: entry.version });
  }
});
