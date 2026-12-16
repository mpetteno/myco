import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
let db;

// Two accounts and the catalogue; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [owner]: 'owner@example.test', [other]: 'other@example.test' } });
  await seedCatalogue(db);
  return { db };
});

beforeEach(async () => ({ db } = await setup()));
afterEach(() => db.close());
const bed = { id: 'bed-1', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };

async function insert(id, name = 'Kitchen garden', place = location) {
  return db.query(
    'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values ($1,$2,500,300,$3) returning *',
    [id, name, place],
  );
}

// A new garden of the owner's, with the session acting as the owner.
async function kitchenGarden() {
  await db.as(owner);
  return (await insert(owner)).rows[0].id;
}

const saveDraft = (gardenId, beds, dimensions = { widthCm: 500, lengthCm: 300 }) =>
  db.query('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)', [
    gardenId,
    crypto.randomUUID(),
    crypto.randomUUID(),
    'Plan',
    { name: 'Kitchen garden', dimensions, beds },
  ]);

test(
  'a garden created without naming its owner belongs to the person who created it',
  { todo: 'red: functions return what callers need (Stage 4)' },
  async () => {
    await db.as(owner);
    const created = await db.query(
      'insert into public.gardens(name,width_cm,length_cm,location) values ($1,500,300,$2) returning owner_id',
      ['Mine', location],
    );
    assert.equal(created.rows[0].owner_id, owner);
  },
);

test('supports multiple independent named gardens per owner', async () => {
  await db.as(owner);
  const first = (await insert(owner)).rows[0];
  await insert(owner, 'Front garden');
  assert.equal(first.version, 1);
  assert.deepEqual(first.location, location);
  assert.equal('beds' in first, false);
  assert.equal((await db.query('select id from public.gardens')).rows.length, 2);
  await db.as(other);
  assert.equal((await db.query('select id from public.gardens')).rows.length, 0);
  await insert(other, 'Other garden');
  assert.equal((await db.query('select id from public.gardens')).rows.length, 1);
});

test('an owner creates a garden under an id the app made, and the same id again is a duplicate', async () => {
  await db.as(owner);
  const id = crypto.randomUUID();
  const create = () =>
    db.query(
      'insert into public.gardens(id,owner_id,name,width_cm,length_cm,location) values ($1,$2,$3,500,300,$4) returning id',
      [id, owner, 'Kitchen garden', location],
    );
  assert.equal((await create()).rows[0].id, id);
  await rejectsWith(create(), '23505');
  assert.equal((await db.query('select id from public.gardens')).rows.length, 1);
});

test('RLS prevents reading, updating or creating a garden for a different owner', async () => {
  const gardenId = await kitchenGarden();
  await db.as(other);
  assert.equal((await db.query('select id from public.gardens where id=$1', [gardenId])).rows.length, 0);
  await rejectsWith(db.query('select public.save_garden_name($1,1,$2)', [gardenId, 'Stolen']), '42501');
  await rejectsWith(db.query("update public.gardens set name='Stolen' where id=$1", [gardenId]), '42501');
  await rejectsWith(insert(owner), '42501');
  // Without `returning`, the read policy does not run on the new row: only the insert policy stops it.
  await rejectsWith(
    db.query('insert into public.gardens(owner_id,name,width_cm,length_cm,location) values ($1,$2,500,300,$3)', [
      owner,
      'Planted garden',
      location,
    ]),
    '42501',
  );
  await db.as(owner);
  assert.equal((await db.query('select id from public.gardens')).rows.length, 1);
  await db.as(null, 'anon');
  await rejectsWith(db.query('select id from public.gardens'), '42501');
});

test('database revision increments atomically and stale saves cannot overwrite newer changes', async () => {
  const gardenId = await kitchenGarden();
  await db.as(owner);
  const rename = (name) => db.query('select * from public.save_garden_name($1,1,$2)', [gardenId, name]);
  const updated = await rename(' Renamed ');
  assert.equal(updated.rows[0].version, 2);
  assert.equal(updated.rows[0].name, 'Renamed');
  await rejectsWith(rename('Stale'), '40001');
  await rejectsWith(db.query('select public.save_garden_name($1,null,$2)', [gardenId, 'No version']), '22023');
  await rejectsWith(db.query('select public.save_garden_name($1,1,$2)', [crypto.randomUUID(), 'Gone']), 'P0002');
  // Nothing in a garden row is written directly: the size is the garden's initial size,
  // and later sizes belong to drafts and records.
  for (const assignment of [
    "name='Direct'",
    'location=location',
    "owner_id='22222222-2222-4222-8222-222222222222'",
    'version=100',
    'updated_at=now()',
    'id=gen_random_uuid()',
    'width_cm=600',
    'length_cm=600',
  ])
    await rejectsWith(db.query(`update public.gardens set ${assignment} where id=$1`, [gardenId]), '42501');
  await rejectsWith(db.query('delete from public.gardens where id=$1', [gardenId]), '42501');
});

test('rejects invalid names, dimensions and regions at the database boundary', async () => {
  const gardenId = await kitchenGarden();
  await db.as(owner);
  await rejectsWith(insert(owner, '   '), '23514');
  for (const width of [0, 12, 9007199254741000])
    await rejectsWith(
      db.query('insert into public.gardens(owner_id,name,width_cm,length_cm,location) values ($1,$2,$3,300,$4)', [
        owner,
        'Invalid',
        width,
        location,
      ]),
      '23514',
    );
  for (const place of [
    null,
    {},
    { ...location, regionCode: 'IT-88' },
    { ...location, countryCode: 'FR' },
    { ...location, displayName: ' ' },
    { ...location, city: 'x'.repeat(101) },
  ])
    await rejectsWith(insert(owner, 'Invalid', place), '23514');
  assert.equal((await insert(owner, 'With a city', { ...location, city: 'Milano' })).rows[0].version, 1);
  const relocate = (place) => db.query('select location from public.save_garden_location($1,1,$2)', [gardenId, place]);
  await rejectsWith(relocate(null), '23514');
  await rejectsWith(relocate({ ...location, regionCode: 'IT-88' }), '23514');
  const moved = await relocate({ ...location, regionCode: 'IT-21', displayName: 'Piemonte' });
  assert.equal(moved.rows[0].location.regionCode, 'IT-21');
});

test('a location with a latitude is refused', async () => {
  await db.as(owner);
  for (const place of [
    { ...location, latitude: 45.46, longitude: 9.19 },
    { ...location, enteredLocation: 'Milano' },
    { ...location, postcode: '20121' },
  ])
    await rejectsWith(insert(owner, 'Located', place), '23514');
});

test('rejects invalid layouts and overlapping beds wherever a layout is saved', async () => {
  const gardenId = await kitchenGarden();
  await db.as(owner);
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
    await assert.rejects(saveDraft(gardenId, beds), (error) => error.code === '23514', JSON.stringify(beds));
  }
  for (const dimensions of [
    null,
    { widthCm: 0, lengthCm: 300 },
    { widthCm: 12, lengthCm: 300 },
    { widthCm: 9007199254741000, lengthCm: 300 },
  ])
    await rejectsWith(saveDraft(gardenId, [], dimensions), '23514');
  // Beds that share an edge do not overlap, whichever is listed first.
  const right = { ...bed, id: 'bed-2', xCm: 100 },
    below = { ...bed, id: 'bed-2', yCm: 100 };
  for (const beds of [
    [bed, right],
    [right, bed],
    [bed, below],
    [below, bed],
  ])
    assert.equal((await saveDraft(gardenId, beds)).rows[0].document.beds.length, 2, JSON.stringify(beds));
  // Tables are written only through the functions above.
  await rejectsWith(db.query('update public.garden_drafts set title=$1', ['Direct']), '42501');
  await rejectsWith(db.query('delete from public.garden_drafts'), '42501');
});
