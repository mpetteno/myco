import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const admin = '11111111-1111-4111-8111-111111111111';
const reader = '22222222-2222-4222-8222-222222222222';
let db, mulchId, organic, starterCount;

// The catalogue, an administrator and one mulch type, Straw; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [admin]: 'admin@example.test', [reader]: 'reader@example.test' } });
  await seedCatalogue(db);
  const starterCount = (await db.query('select count(*)::int as count from public.mulch_types')).rows[0].count;
  const organic = (await db.query("select id from public.mulch_categories where code='organic'")).rows[0].id;
  await db.query('insert into public.catalogue_administrators(user_id) values ($1)', [admin]);
  await db.as(admin);
  const mulchId = (
    await db.query(
      "insert into public.mulch_types(name,notes,category_id) values ('Straw','Dry material',$1) returning id",
      [organic],
    )
  ).rows[0].id;
  return { db, mulchId, organic, starterCount };
});

beforeEach(async () => ({ db, mulchId, organic, starterCount } = await setup()));
afterEach(() => db.close());

test('signed-in readers can browse mulch types but cannot create, edit, delete or promote themselves', async () => {
  await db.as(reader);
  assert.equal((await db.query('select name from public.mulch_types where id=$1', [mulchId])).rows[0].name, 'Straw');
  await rejectsWith(
    db.query("insert into public.mulch_types(name,category_id) values ('Unauthorised',$1)", [organic]),
    '42501',
  );
  assert.equal((await db.query("update public.mulch_types set notes='Unauthorised' returning id")).rows.length, 0);
  await rejectsWith(db.query('delete from public.mulch_types where id=$1', [mulchId]), '42501');
  await rejectsWith(db.query('insert into public.catalogue_administrators(user_id) values ($1)', [reader]), '42501');
});

test('administrators can create and revise mulch types with stale-save protection and immutable metadata', async () => {
  await db.as(admin);
  assert.equal(
    (
      await db.query("update public.mulch_types set notes='Revised' where id=$1 and version=1 returning version", [
        mulchId,
      ])
    ).rows[0].version,
    2,
  );
  assert.equal(
    (await db.query("update public.mulch_types set name='Stale' where id=$1 and version=1 returning id", [mulchId]))
      .rows.length,
    0,
  );
  for (const assignment of ['version=99', 'id=gen_random_uuid()', 'created_at=now()', 'updated_at=now()'])
    await rejectsWith(db.query(`update public.mulch_types set ${assignment} where id=$1`, [mulchId]), '42501');
  await rejectsWith(
    db.query("insert into public.mulch_types(name,category_id,version) values ('Forged',$1,99)", [organic]),
    '42501',
  );
  await rejectsWith(
    db.query("insert into public.mulch_types(name,category_id,role) values ('Forged',$1,'green_manure_cuttings')", [
      organic,
    ]),
    '42501',
  );
  await rejectsWith(db.query('delete from public.mulch_types where id=$1', [mulchId]), '42501');
  const row = (
    await db.query(
      "insert into public.mulch_types(name,category_id) values ('Wood chips',$1) returning notes,version",
      [organic],
    )
  ).rows[0];
  assert.deepEqual(row, { notes: '', version: 1 });
  await rejectsWith(db.query("insert into public.mulch_types(name) values ('No category')"), '23502');
});

test('a material keeps its category: clearing it is refused', async () => {
  await db.as(admin);
  await rejectsWith(db.query('update public.mulch_types set category_id=null where id=$1', [mulchId]), '23502');
});

test('mulch catalogue rejects blank, oversized and case-insensitive duplicate names', async () => {
  await db.as(admin);
  for (const name of ['', '   ', 'x'.repeat(101)])
    await rejectsWith(
      db.query('insert into public.mulch_types(name,category_id) values ($1,$2)', [name, organic]),
      '23514',
    );
  await rejectsWith(
    db.query("insert into public.mulch_types(name,category_id) values (' straw ',$1)", [organic]),
    '23505',
  );
  await rejectsWith(
    db.query('update public.mulch_types set notes=$1 where id=$2', ['x'.repeat(2001), mulchId]),
    '23514',
  );
});

test('anonymous users are denied and the existing administrator role can be granted and revoked for mulch', async () => {
  await db.as(null, 'anon');
  await rejectsWith(db.query('select * from public.mulch_types'), '42501');
  await rejectsWith(
    db.query("insert into public.mulch_types(name,category_id) values ('Anonymous',$1)", [organic]),
    '42501',
  );
  await db.as();
  await db.query('insert into public.catalogue_administrators(user_id) values ($1)', [reader]);
  await db.as(reader);
  assert.equal(
    (await db.query("update public.mulch_types set notes='Additional admin' where id=$1 returning id", [mulchId])).rows
      .length,
    1,
  );
  await db.as();
  await db.query('delete from public.catalogue_administrators where user_id=$1', [reader]);
  await db.as(reader);
  assert.equal(
    (await db.query("update public.mulch_types set notes='Revoked' where id=$1 returning id", [mulchId])).rows.length,
    0,
  );
  assert.equal(
    (await db.query('select count(*)::int as count from public.mulch_types')).rows[0].count,
    starterCount + 1,
    'only Straw was added: the reader wrote nothing while not an administrator',
  );
});

test('a material has a look of the list, other until an administrator chooses one', async () => {
  await db.as(admin);
  const look = async () => (await db.query('select look from public.mulch_types where id=$1', [mulchId])).rows[0].look;
  assert.equal(await look(), 'other');
  for (const chosen of ['straw', 'hay', 'leaves', 'bark', 'cardboard', 'compost', 'grass', 'fabric', 'other']) {
    await db.query('update public.mulch_types set look=$1 where id=$2', [chosen, mulchId]);
    assert.equal(await look(), chosen);
  }
  // The colours of what a material is, not of what it looks like, are no look to choose.
  for (const refused of ['living', 'greenManure', 'Straw', ''])
    await rejectsWith(db.query('update public.mulch_types set look=$1 where id=$2', [refused, mulchId]), '23514');
  await rejectsWith(db.query('update public.mulch_types set look=null where id=$1', [mulchId]), '23502');
  const created = await db.query(
    "insert into public.mulch_types(name,category_id,look) values ('Wood chips',$1,'bark') returning look",
    [organic],
  );
  assert.deepEqual(created.rows, [{ look: 'bark' }]);
  await db.as(reader);
  assert.equal((await db.query("update public.mulch_types set look='hay' returning id")).rows.length, 0);
  assert.equal(await look(), 'other', 'a reader chooses no look');
});

test('one mulch material can carry the compost role', async () => {
  await db.as(null);
  const marked = await db.query(
    "update public.mulch_types set role='compost' where lower(btrim(name))='compost' returning role",
  );
  assert.deepEqual(marked.rows, [{ role: 'compost' }]);
  await rejectsWith(
    db.query("insert into public.mulch_types(name,category_id,role) values ('More compost',$1,'compost')", [organic]),
    '23505',
  );
});
