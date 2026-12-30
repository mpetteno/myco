import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';

const admin = '11111111-1111-4111-8111-111111111111';
const reader = '22222222-2222-4222-8222-222222222222';
let db, familyA, familyB, plantA, plantB, ruleId;

// Two families, two crops and a rule, made by the administrator; each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({ users: { [admin]: 'admin@example.test', [reader]: 'reader@example.test' } });
  await db.query('insert into public.catalogue_administrators(user_id) values ($1)', [admin]);
  await db.as(admin);
  familyA = (
    await db.query(
      "insert into public.plant_families(name,plant_spacing_cm,row_spacing_cm) values ('Family A',30,40) returning id",
    )
  ).rows[0].id;
  familyB = (await db.query("insert into public.plant_families(name) values ('Family B') returning id")).rows[0].id;
  plantA = (
    await db.query("insert into public.crops(name,family_id,plant_spacing_cm) values ('Type A',$1,12.5) returning id", [
      familyA,
    ])
  ).rows[0].id;
  plantB = (await db.query("insert into public.crops(name,family_id) values ('Type B',$1) returning id", [familyB]))
    .rows[0].id;
  ruleId = (await insertRule(['crop', plantA], ['family', familyB])).rows[0].id;
  return { db, familyA, familyB, plantA, plantB, ruleId };
});

beforeEach(async () => ({ db, familyA, familyB, plantA, plantB, ruleId } = await setup()));
afterEach(() => db.close());

async function insertRule(first, second, relationship = 'companion') {
  const [a, b] = [`${first[0]}:${first[1]}`, `${second[0]}:${second[1]}`].sort();
  const parts = [a.split(':'), b.split(':')];
  return db.query(
    'insert into public.companion_rules(family_a_id,crop_a_id,family_b_id,crop_b_id,relationship) values($1,$2,$3,$4,$5) returning id',
    [
      parts[0][0] === 'family' ? parts[0][1] : null,
      parts[0][0] === 'crop' ? parts[0][1] : null,
      parts[1][0] === 'family' ? parts[1][1] : null,
      parts[1][0] === 'crop' ? parts[1][1] : null,
      relationship,
    ],
  );
}

test('all signed-in users can read the global catalogue but cannot promote themselves or change it', async () => {
  await db.as(reader);
  assert.equal((await db.query('select id from public.plant_families')).rows.length, 2);
  assert.equal((await db.query('select id from public.crops')).rows.length, 2);
  assert.equal((await db.query('select id from public.companion_rules')).rows.length, 1);
  assert.equal((await db.query('select user_id from public.catalogue_administrators')).rows.length, 0);
  await rejectsWith(db.query('insert into public.catalogue_administrators(user_id) values ($1)', [reader]), '42501');
  await rejectsWith(db.query('delete from public.catalogue_administrators where user_id=$1', [admin]), '42501');
  await rejectsWith(db.query("insert into public.plant_families(name) values ('Unauthorised')"), '42501');
  await rejectsWith(
    db.query("insert into public.crops(name,family_id) values ('Unauthorised',$1)", [familyA]),
    '42501',
  );
  await rejectsWith(insertRule(['family', familyA], ['family', familyB]), '42501');
  for (const [table, id] of [
    ['plant_families', familyA],
    ['crops', plantA],
    ['companion_rules', ruleId],
  ]) {
    assert.equal(
      (await db.query(`update public.${table} set notes='Unauthorised' where id=$1 returning id`, [id])).rows.length,
      0,
    );
    await rejectsWith(db.query(`delete from public.${table} where id=$1`, [id]), '42501');
  }
});

test('administrators can edit with revision checks but cannot set identity, timestamps, revisions or roles', async () => {
  await db.as(admin);
  assert.deepEqual((await db.query('select user_id from public.catalogue_administrators')).rows, [{ user_id: admin }]);
  for (const [table, id] of [
    ['plant_families', familyA],
    ['crops', plantA],
    ['companion_rules', ruleId],
  ]) {
    // A rule's crop is touched when the rule is saved, so read the version to send.
    const { version } = (await db.query(`select version from public.${table} where id=$1`, [id])).rows[0];
    assert.equal(
      (
        await db.query(`update public.${table} set notes='Revised' where id=$1 and version=$2 returning version`, [
          id,
          version,
        ])
      ).rows[0].version,
      version + 1,
    );
    assert.equal(
      (
        await db.query(`update public.${table} set notes='Stale' where id=$1 and version=$2 returning id`, [
          id,
          version,
        ])
      ).rows.length,
      0,
    );
    for (const assignment of ['version=99', 'id=gen_random_uuid()', 'updated_at=now()'])
      await rejectsWith(db.query(`update public.${table} set ${assignment} where id=$1`, [id]), '42501');
  }
  await rejectsWith(db.query('insert into public.catalogue_administrators(user_id) values ($1)', [reader]), '42501');
});

test('a family says whether its green manure is noted: off until an administrator turns it on', async () => {
  const noted = async (id) =>
    (await db.query('select green_manure_note from public.plant_families where id=$1', [id])).rows[0].green_manure_note;
  await db.as(reader);
  assert.equal(await noted(familyA), false, 'everyone signed in reads it');
  assert.equal(
    (await db.query('update public.plant_families set green_manure_note=true where id=$1 returning id', [familyA])).rows
      .length,
    0,
  );
  await db.as(admin);
  assert.equal(await noted(familyA), false, 'a reader turns nothing on');
  await db.query('update public.plant_families set green_manure_note=true where id=$1', [familyA]);
  assert.equal(await noted(familyA), true);
  assert.equal(await noted(familyB), false);
  const created = await db.query(
    "insert into public.plant_families(name,green_manure_note) values ('Family C',true) returning green_manure_note",
  );
  assert.deepEqual(created.rows, [{ green_manure_note: true }]);
  await rejectsWith(
    db.query('update public.plant_families set green_manure_note=null where id=$1', [familyA]),
    '23502',
  );
});

test('an administrator inserts a new entry of a form under the id the app chose, and no other id', async () => {
  const insertable = await db.query(`select table_name as name from information_schema.column_privileges
    where grantee = 'authenticated' and table_schema = 'public' and column_name = 'id' and privilege_type = 'INSERT'
    order by 1`);
  assert.deepEqual(
    insertable.rows.map((row) => row.name),
    [
      'calendar_coverage',
      'calendar_profiles',
      'crops',
      // The app names a garden's id.
      'gardens',
      'mulch_categories',
      'mulch_types',
      'plant_cultivars',
      'plant_families',
      'product_categories',
      'products',
    ],
  );
  await db.as(admin);
  const id = crypto.randomUUID();
  const saved = await db.query("insert into public.plant_families(id,name) values ($1,'Chosen') returning id", [id]);
  assert.equal(saved.rows[0].id, id);
  await rejectsWith(
    db.query("insert into public.plant_families(id,name) values ($1,'Again') returning id", [id]),
    '23505',
  );
  // A new crop and a new cultivar are written with their formats, as their forms send them.
  const crop = await db.query(
    `insert into public.crops(id,family_id,name,formats) values ($1,$2,'With formats',$3) returning id, formats`,
    [crypto.randomUUID(), id, ['F1', 'Standard']],
  );
  assert.deepEqual(crop.rows[0].formats, ['F1', 'Standard']);
  const cultivar = await db.query(
    `insert into public.plant_cultivars(id,crop_id,name,formats) values ($1,$2,'Grafted one',$3) returning formats`,
    [crypto.randomUUID(), crop.rows[0].id, ['Grafted']],
  );
  assert.deepEqual(cultivar.rows[0].formats, ['Grafted']);
});

test('checks references, positive spacing, names, canonical pairs and case-insensitive duplicates', async () => {
  await db.as(admin);
  assert.equal(
    Number(
      (await db.query('select plant_spacing_cm from public.crops where id=$1', [plantA])).rows[0].plant_spacing_cm,
    ),
    12.5,
  );
  for (const distance of ['0', '-5', 'NaN', 'Infinity', '9007199254740992'])
    await rejectsWith(
      db.query('update public.plant_families set plant_spacing_cm=$1 where id=$2', [distance, familyA]),
      '23514',
    );
  await rejectsWith(db.query("insert into public.plant_families(name) values (' family a ')"), '23505');
  await rejectsWith(db.query("insert into public.plant_families(name) values ('  ')"), '23514');
  await rejectsWith(db.query("insert into public.crops(name,family_id) values ('Missing',gen_random_uuid())"), '23503');
  await rejectsWith(db.query("insert into public.crops(name,family_id) values ('TYPE A',$1)", [familyA]), '23505');
  await rejectsWith(insertRule(['family', familyB], ['crop', plantA]), '23505');
  await rejectsWith(
    db.query("insert into public.companion_rules(family_a_id,crop_b_id,relationship) values ($1,$2,'caution')", [
      familyA,
      plantB,
    ]),
    '23514',
  );
  await rejectsWith(db.query("insert into public.companion_rules(relationship) values ('companion')"), '23514');
  await rejectsWith(insertRule(['family', familyA], ['family', familyB], 'blocked'), '23514');
  await insertRule(['family', familyA], ['family', familyB], 'caution');
  await insertRule(['crop', plantA], ['crop', plantB]);
  await insertRule(['family', familyA], ['family', familyA]);
});

test('anonymous access is denied and adding/removing additional administrators takes effect immediately', async () => {
  await db.as(null, 'anon');
  for (const table of ['catalogue_administrators', 'plant_families', 'crops', 'companion_rules'])
    await rejectsWith(db.query(`select * from public.${table}`), '42501');
  await db.as();
  await db.query('insert into public.catalogue_administrators(user_id) values ($1)', [reader]);
  await db.as(reader);
  assert.equal(
    (await db.query("update public.plant_families set notes='Additional admin' where id=$1 returning id", [familyA]))
      .rows.length,
    1,
  );
  await db.as();
  await db.query('delete from public.catalogue_administrators where user_id=$1', [reader]);
  await db.as(reader);
  assert.equal(
    (await db.query("update public.plant_families set notes='Revoked' where id=$1 returning id", [familyA])).rows
      .length,
    0,
  );
  assert.equal((await db.query('select id from public.plant_families')).rows.length, 2);
});

test('plant border defaults are readable by everyone, writable only by admins and validated on the grid', async () => {
  await db.as(admin);
  assert.equal(
    Number(
      (await db.query('select border_distance_cm from public.crops where id=$1', [plantA])).rows[0].border_distance_cm,
    ),
    15,
  );
  for (const value of [0, -5, 12, 12.5, 'NaN', 'Infinity', '9007199254740995'])
    await rejectsWith(db.query('update public.crops set border_distance_cm=$1 where id=$2', [value, plantA]), '23514');
  await rejectsWith(db.query('update public.crops set border_distance_cm=null where id=$1', [plantA]), '23502');
  const before = (await db.query('select version from public.crops where id=$1', [plantA])).rows[0].version;
  const saved = (
    await db.query('update public.crops set border_distance_cm=25 where id=$1 returning border_distance_cm,version', [
      plantA,
    ])
  ).rows[0];
  assert.equal(Number(saved.border_distance_cm), 25);
  assert.equal(Number(saved.version), Number(before) + 1);
  await db.as(reader);
  assert.equal(
    (await db.query('update public.crops set border_distance_cm=5 where id=$1 returning id', [plantA])).rows.length,
    0,
  );
  assert.equal(
    Number(
      (await db.query('select border_distance_cm from public.crops where id=$1', [plantA])).rows[0].border_distance_cm,
    ),
    25,
  );
  await db.as(null, 'anon');
  await rejectsWith(db.query('select border_distance_cm from public.crops'), '42501');
});

test('the account command, with the secret key, gives and takes the right to edit the catalogue', async () => {
  await db.as(null, 'service_role');
  await db.query('insert into public.catalogue_administrators(user_id) values ($1) on conflict do nothing', [reader]);
  assert.equal((await db.query('select user_id from public.catalogue_administrators')).rows.length, 2);
  await db.query('delete from public.catalogue_administrators where user_id=$1', [reader]);
  assert.equal((await db.query('select user_id from public.catalogue_administrators')).rows.length, 1);
});
