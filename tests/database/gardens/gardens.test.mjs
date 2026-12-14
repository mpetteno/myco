import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { actAs, createDatabase } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
let db, gardenId;

before(async () => {
  db = await createDatabase({ users: { [owner]: 'owner@example.test', [other]: 'other@example.test' } });
  await seedCatalogue(db);
});

after(() => db.close());
const asUser = (id) => actAs(db, id);
const bed = { id: 'bed-1', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };

async function insert(id, name = 'Kitchen garden', place = location) {
  return db.query(
    'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values ($1,$2,500,300,$3) returning *',
    [id, name, place],
  );
}

const saveDraft = (beds, dimensions = { widthCm: 500, lengthCm: 300 }) =>
  db.query('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)', [
    gardenId,
    crypto.randomUUID(),
    crypto.randomUUID(),
    'Plan',
    { name: 'Kitchen garden', dimensions, beds },
  ]);

test('supports multiple independent named gardens per owner', async () => {
  await asUser(owner);
  const first = (await insert(owner)).rows[0];
  gardenId = first.id;
  await insert(owner, 'Front garden');
  assert.equal(first.version, 1);
  assert.deepEqual(first.location, location);
  assert.equal('beds' in first, false);
  assert.equal((await db.query('select id from public.gardens')).rows.length, 2);
  await asUser(other);
  assert.equal((await db.query('select id from public.gardens')).rows.length, 0);
  await insert(other, 'Other garden');
  assert.equal((await db.query('select id from public.gardens')).rows.length, 1);
});

test('RLS prevents reading, updating or creating a garden for a different owner', async () => {
  await asUser(other);
  assert.equal((await db.query('select id from public.gardens where id=$1', [gardenId])).rows.length, 0);
  assert.equal(
    (await db.query("update public.gardens set name='Stolen' where id=$1 returning id", [gardenId])).rows.length,
    0,
  );
  await assert.rejects(insert(owner), (error) => error.code === '42501');
  await actAs(db, null, 'anon');
  await assert.rejects(db.query('select id from public.gardens'), (error) => error.code === '42501');
});

test('database revision increments atomically and stale saves cannot overwrite newer changes', async () => {
  await asUser(owner);
  const updated = await db.query("update public.gardens set name='Renamed' where id=$1 and version=1 returning *", [
    gardenId,
  ]);
  assert.equal(updated.rows[0].version, 2);
  assert.equal(updated.rows[0].name, 'Renamed');
  assert.equal(
    (await db.query("update public.gardens set name='Stale' where id=$1 and version=1 returning id", [gardenId])).rows
      .length,
    0,
  );
  // The size is the garden's initial size: later sizes belong to drafts and records.
  for (const assignment of [
    "owner_id='22222222-2222-4222-8222-222222222222'",
    'version=100',
    'updated_at=now()',
    'id=gen_random_uuid()',
    'width_cm=600',
    'length_cm=600',
  ])
    await assert.rejects(
      db.query(`update public.gardens set ${assignment} where id=$1`, [gardenId]),
      (error) => error.code === '42501',
    );
  await assert.rejects(
    db.query('delete from public.gardens where id=$1', [gardenId]),
    (error) => error.code === '42501',
  );
});

test('rejects invalid names, dimensions and regions at the database boundary', async () => {
  await asUser(owner);
  await assert.rejects(insert(owner, '   '), (error) => error.code === '23514');
  for (const width of [0, 12, 9007199254741000])
    await assert.rejects(
      db.query('insert into public.gardens(owner_id,name,width_cm,length_cm,location) values ($1,$2,$3,300,$4)', [
        owner,
        'Invalid',
        width,
        location,
      ]),
      (error) => error.code === '23514',
    );
  for (const place of [
    null,
    {},
    { ...location, regionCode: 'IT-88' },
    { ...location, countryCode: 'FR' },
    { ...location, displayName: ' ' },
    { ...location, latitude: 45 },
    { ...location, latitude: 95, longitude: 9 },
    { ...location, city: 'x'.repeat(101) },
  ])
    await assert.rejects(insert(owner, 'Invalid', place), (error) => error.code === '23514');
  assert.equal(
    (await insert(owner, 'With coordinates', { ...location, city: 'Milano', latitude: 45.46, longitude: 9.19 })).rows[0]
      .version,
    1,
  );
  await assert.rejects(
    db.query('update public.gardens set location=null where id=$1', [gardenId]),
    (error) => error.code === '23514',
  );
  await assert.rejects(
    db.query('update public.gardens set location=$2 where id=$1', [gardenId, { ...location, regionCode: 'IT-88' }]),
    (error) => error.code === '23514',
  );
  const moved = await db.query('update public.gardens set location=$2 where id=$1 returning location,version', [
    gardenId,
    { ...location, regionCode: 'IT-21', displayName: 'Piemonte' },
  ]);
  assert.equal(moved.rows[0].location.regionCode, 'IT-21');
});

test('rejects invalid layouts and overlapping beds wherever a layout is saved', async () => {
  await asUser(owner);
  for (const beds of [
    null,
    {},
    [null],
    [{ ...bed, widthCm: 0 }],
    [{ ...bed, xCm: -5 }],
    [{ ...bed, xCm: 1 }],
    [{ ...bed, xCm: 450 }],
    [{ ...bed, name: '' }],
    [{ ...bed, widthCm: '100' }],
    [bed, { ...bed }],
    [bed, { ...bed, id: 'bed-2', xCm: 50 }],
  ]) {
    await assert.rejects(saveDraft(beds), (error) => error.code === '22023', JSON.stringify(beds));
  }
  for (const dimensions of [
    null,
    { widthCm: 0, lengthCm: 300 },
    { widthCm: 12, lengthCm: 300 },
    { widthCm: 9007199254741000, lengthCm: 300 },
  ])
    await assert.rejects(saveDraft([], dimensions), (error) => error.code === '22023');
  const touching = await saveDraft([bed, { ...bed, id: 'bed-2', xCm: 100 }]);
  assert.equal(touching.rows[0].document.beds.length, 2);
  // Tables are written only through the functions above.
  await assert.rejects(
    db.query('update public.garden_drafts set title=$1', ['Direct']),
    (error) => error.code === '42501',
  );
  await assert.rejects(db.query('delete from public.garden_drafts'), (error) => error.code === '42501');
});
