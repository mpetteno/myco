import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

const owner = '11111111-1111-4111-8111-111111111111',
  editor = '22222222-2222-4222-8222-222222222222',
  outsider = '33333333-3333-4333-8333-333333333333';

const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };

const area = patternArea('single'),
  crop = area.pattern.crop;

const scene = {
  name: 'Delete target',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ id: 'bed-a', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 200, areaPlan: patternPlan(area) }],
  seedbed: { links: [], manual: [{ crop, seeds: 6 }] },
};

const composter = { id: crypto.randomUUID(), name: 'Bin', shape: 'cube', sideCm: 90, xCm: 250, yCm: 0 };

// Every table that holds rows of one garden.
const owned = [
  'garden_members',
  'garden_drafts',
  'garden_draft_activities',
  'garden_records',
  'garden_record_revisions',
  'garden_composter_readings',
  'garden_activities',
  'garden_activity_receipts',
  'garden_seedbed_events',
  'garden_notes',
  'garden_note_deletions',
  'garden_calendar_subscriptions',
  'garden_work_photos',
  'garden_day_photos',
  'garden_care_marks',
];

// A care rule of the catalogue, for the care a garden puts aside.
const careRule = '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0052';

let db, garden, other;
const one = async (sql, args) => (await db.query(sql, args)).rows[0];

// The recovery log has no garden id: its copies belong to a garden through their record.
const throughRecord = {
  garden_record_revisions: 'public.garden_record_revisions t join public.garden_records r on r.id = t.record_id',
};

// A photo uploaded for the garden, not yet of anything: its path.
async function storedPhoto(id) {
  const photo = crypto.randomUUID(),
    path = `${id}/${photo}`;
  await db.query('select public.stage_note_photo($1,$2)', [id, photo]);
  await db.query("insert into storage.objects(bucket_id,name) values('garden-note-images',$1)", [path]);
  return path;
}

// `r` is the row that names the garden.
async function count(table, id = garden) {
  const rows = throughRecord[table] ?? `public.${table} r`;
  return Number((await one(`select count(*) from ${rows} where r.garden_id=$1`, [id])).count);
}

const remove = (version = 1) => db.query('select public.delete_garden($1,$2)', [garden, version]);

// Puts at least one row of the garden in every table it owns.
async function fill(id) {
  await db.query('select public.share_garden($1,$2)', [id, 'editor@example.test']);
  const draft = await one('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)', [
    id,
    crypto.randomUUID(),
    crypto.randomUUID(),
    'Plan',
    scene,
  ]);
  // Recording the whole draft empties its planner list but keeps the list.
  await db.query('select public.save_garden_draft_activities($1,$2,$3,null,$4,$5)', [
    id,
    draft.id,
    draft.version,
    crypto.randomUUID(),
    JSON.stringify([{ id: 'row-1', activityType: 'care', bedId: 'bed-a', plannedDate: '', title: '', notes: '' }]),
  ]);
  const today = (await one("select (now() at time zone 'UTC')::date::text as day")).day;
  const recorded = await one("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
    id,
    draft.id,
    draft.version,
    crypto.randomUUID(),
    crypto.randomUUID(),
    today,
    'Recorded',
    '',
    null,
  ]);
  const corrected = await one("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,$9,$10)", [
    id,
    recorded.id,
    recorded.version,
    crypto.randomUUID(),
    today,
    'Corrected',
    '',
    { ...recorded.scene, composters: [composter] },
    'layout',
    null,
  ]);
  await db.query('select public.record_garden_composter_reading($1,$2,$3,$4,null,$5,40,$6,$7)', [
    id,
    composter.id,
    corrected.id,
    corrected.version,
    crypto.randomUUID(),
    today,
    'UTC',
  ]);
  const { info } = await one('select public.review_garden_draft($1,$2,$3,$4) as info', [
    id,
    draft.id,
    draft.version,
    'UTC',
  ]);
  const sowing = (
    await db.query('select * from public.schedule_garden_activities($1,$2,$3,$4,$5,$6,$7,$8)', [
      id,
      draft.id,
      draft.version,
      'UTC',
      info.baseId,
      info.baseVersion,
      crypto.randomUUID(),
      JSON.stringify([
        { activityType: 'care', plannedDate: today, title: 'Water' },
        {
          activityType: 'seedbed_sowing',
          plannedDate: today,
          title: 'Sow',
          seedbedLines: [{ crop, planned: 6, buffer: 6, sources: [] }],
        },
      ]),
    ])
  ).rows[1];
  await db.query("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7)", [
    id,
    sowing.id,
    sowing.version,
    crypto.randomUUID(),
    today,
    '',
    JSON.stringify([{ actual: 6, lost: 0, discarded: 0 }]),
  ]);
  await db.query("select public.record_garden_seedbed_adjustment($1,$2,$3,$4,'UTC',$5,$6,$7,$8,$9)", [
    id,
    crypto.randomUUID(),
    'seedbed_discard',
    today,
    crop.id,
    1,
    'Discard a weak seedling',
    '',
    [await storedPhoto(id)],
  ]);
  await db.query("select public.save_garden_day_photos($1,$2,null,'{}',$3)", [id, today, [await storedPhoto(id)]]);
  await db.query('select * from public.save_garden_note($1,$2,null,$3,$4,$5,$6,$7,$8,$9,$10,$11,null)', [
    id,
    crypto.randomUUID(),
    crypto.randomUUID(),
    'garden',
    null,
    null,
    null,
    today,
    'UTC',
    'A note',
    'observation',
  ]);
  const deleted = crypto.randomUUID();
  await db.query('select * from public.save_garden_note($1,$2,null,$3,$4,null,null,null,$5,$6,$7,null,null)', [
    id,
    deleted,
    crypto.randomUUID(),
    'garden',
    today,
    'UTC',
    'A deleted note',
  ]);
  await db.query('select public.delete_garden_note($1,$2,1)', [id, deleted]);
  await db.query("select public.save_garden_calendar_subscription($1,null,array['planned'],array['care'])", [id]);
  const aside = [{ id: crypto.randomUUID(), kind: 'not_followed', ruleId: careRule, cropId: crop.id }];
  await db.query('select public.mark_garden_care($1,$2)', [id, JSON.stringify(aside)]);
}

// Two filled gardens of the owner, one to delete and one to keep; each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'other@example.test' },
  });
  await seedCatalogue(db);
  await db.query(
    `with family as (insert into public.plant_families(name) values('Solanaceae') returning id)
     insert into public.care_rules(id,family_id,kind,name) select $1,id,'feeding','Top dressing' from family`,
    [careRule],
  );
  await db.as(owner);
  const create = async (name) =>
    (
      await one(
        'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
        [owner, name, location],
      )
    ).id;
  garden = await create('Delete target');
  other = await create('Keep this garden');
  await fill(garden);
  await fill(other);
  return { db, garden, other };
});

beforeEach(async () => ({ db, garden, other } = await setup()));
afterEach(() => db.close());

test('only the owner can delete; direct writes and anonymous calls remain blocked', async () => {
  for (const user of [editor, outsider]) {
    await db.as(user);
    await rejectsWith(remove(), '42501');
  }
  await db.as(owner);
  await rejectsWith(db.query('delete from public.gardens where id=$1', [garden]), '42501');
  await db.as(null, 'anon');
  await rejectsWith(remove(), '42501');
  // Without a signed-in user the function itself refuses, whoever calls it.
  await db.as(null);
  await rejectsWith(remove(), '42501');
});

test('stale revisions preserve all garden data and invalid revision inputs are rejected', async () => {
  await db.as(owner);
  await db.query('select public.save_garden_name($1,1,$2)', [garden, 'Latest name']);
  await rejectsWith(remove(1), '40001');
  await rejectsWith(remove(null), '22023');
  assert.equal(Number((await one('select count(*) from public.gardens where id=$1', [garden])).count), 1);
  await db.as(null);
  for (const table of owned) assert.ok((await count(table)) > 0, table);
});

test('confirmed owner deletion cascades everything the garden owns, preserving other gardens and allowing retries', async () => {
  await db.as(owner);
  await remove(1);
  await remove(1);
  await db.as(null);
  for (const table of owned) assert.equal(await count(table), 0, table);
  assert.equal(Number((await one('select count(*) from public.gardens where id=$1', [garden])).count), 0);
  assert.equal((await one('select name from public.gardens where id=$1', [other])).name, 'Keep this garden');
  for (const table of owned) assert.ok((await count(table, other)) > 0, table);
});

// An account is deleted by Supabase's Auth, with a role of its own that may use nothing of the app.
const deleteAccount = async (id) => {
  await db.as(null, 'supabase_auth_admin');
  await db.query('delete from auth.users where id=$1', [id]);
  await db.as(null);
};

// A note with a photo, which the note's going leaves for cleanup.
async function photoNote(id) {
  await db.as(owner);
  const path = await storedPhoto(id);
  await db.query(
    "select public.save_garden_note($1,$2,null,$3,'garden',null,null,null,'2020-06-05','UTC','A photo',null,$4)",
    [id, crypto.randomUUID(), crypto.randomUUID(), path],
  );
  return path;
}

test("deleting the owner's account deletes their gardens, and leaves the photos of their notes and work for cleanup", async () => {
  const path = await photoNote(garden);
  await deleteAccount(owner);
  for (const table of owned) assert.equal(await count(table), 0, table);
  assert.equal(Number((await one('select count(*) from public.gardens')).count), 0);
  assert.equal((await one('select state from public.photo_uploads where path=$1', [path])).state, 'retired');
  assert.equal((await one("select count(*)::int as n from public.photo_uploads where state<>'retired'")).n, 0);
});

// The triggers after a delete, or after any update, of the tables an account's going reaches.
// Postgres 17, which Supabase runs, fires an after trigger of a cascade as the role that began the
// delete: Auth's, which may not use the app's functions. The tests run on Postgres 18, which no longer
// does that, so they cannot fail as Supabase would; the browser smoke tests delete such an account there.
test('what runs after a row goes with an account runs with its own rights', async () => {
  await db.as(null);
  const { rows } = await db.query(`
      with recursive reached as (
        select 'auth.users'::regclass::oid as id
        union
        select c.conrelid from pg_constraint c join reached r on c.confrelid = r.id
        where c.contype = 'f' and c.confdeltype in ('c', 'n')
      )
      select t.tgname as name, p.prosecdef as own_rights
      from pg_trigger t join pg_proc p on p.oid = t.tgfoid
      where t.tgrelid in (select id from reached) and not t.tgisinternal and t.tgtype & 2 = 0
        and (t.tgtype & 8 <> 0 or t.tgtype & 16 <> 0 and t.tgattr = '')
      order by 1`);
  for (const name of ['garden_notes_retire_photo', 'garden_work_photos_retire_photo', 'garden_day_photos_retire_photo'])
    assert.ok(rows.some((trigger) => trigger.name === name));
  assert.deepEqual(
    rows.filter((trigger) => !trigger.own_rights).map((trigger) => trigger.name),
    [],
  );
});

test("deleting a member's account keeps the garden and all they did in it", async () => {
  await photoNote(garden);
  await db.as(editor);
  await db.query('select public.save_garden_note($1,$2,null,$3,$4,null,null,null,$5,$6,$7,null,null)', [
    garden,
    crypto.randomUUID(),
    crypto.randomUUID(),
    'garden',
    '2020-06-05',
    'UTC',
    'A note of the member',
  ]);
  await db.as(null);
  const before = {};
  for (const table of owned) before[table] = await count(table);
  await deleteAccount(editor);
  for (const table of owned)
    assert.equal(await count(table), before[table] - (table === 'garden_members' ? 1 : 0), table);
  const note = await one("select author_id from public.garden_notes where body='A note of the member'");
  assert.equal(note.author_id, null);
});

test('every table with a garden_id belongs to the list this test checks', async () => {
  await db.as(null);
  const tables = (
    await db.query(`select table_name from information_schema.columns
    where table_schema='public' and column_name='garden_id' and table_name in (select tablename from pg_tables where schemaname='public')
    order by table_name`)
  ).rows.map((row) => row.table_name);
  // photo_uploads keeps its rows on purpose: the cleanup job needs them to remove the files.
  assert.deepEqual(
    tables.filter((name) => name !== 'photo_uploads'),
    owned.filter((name) => !(name in throughRecord)).sort(),
  );
});
