import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const owner = '11111111-1111-4111-8111-111111111111';
const editor = '22222222-2222-4222-8222-222222222222';
const outsider = '33333333-3333-4333-8333-333333333333';
const unconfirmed = '44444444-4444-4444-8444-444444444444';
const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
let db, gardenId, privateId;

// Two gardens of the owner, neither shared yet; each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'Editor@example.test', [outsider]: 'outsider@example.test' },
    unconfirmedUsers: { [unconfirmed]: 'unconfirmed@example.test' },
  });
  await seedCatalogue(db);
  await db.as(owner);
  const create = async (name) =>
    (
      await db.query(
        'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values ($1,$2,500,300,$3) returning id',
        [owner, name, location],
      )
    ).rows[0].id;
  gardenId = await create('Shared garden');
  privateId = await create('Private garden');
  return { db, gardenId, privateId };
});

beforeEach(async () => ({ db, gardenId, privateId } = await setup()));
afterEach(() => db.close());

const share = (id, email) => db.query('select public.share_garden($1,$2)', [id, email]);
const unshare = (id, userId) => db.query('select public.unshare_garden($1,$2)', [id, userId]);
const members = (id) => db.query('select * from public.list_garden_members($1)', [id]);

// The owner shares the garden with the editor and saves a draft in it.
async function shareWithDraft() {
  await db.as(owner);
  await share(gardenId, 'editor@example.test');
  await db.query('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)', [
    gardenId,
    crypto.randomUUID(),
    crypto.randomUUID(),
    'Plan',
    { name: 'Shared garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] },
  ]);
}

test('owner shares by exact, case-insensitive confirmed email and duplicate sharing is harmless', async () => {
  await db.as(owner);
  assert.deepEqual((await members(gardenId)).rows, []);
  await share(gardenId, '  editor@EXAMPLE.test  ');
  await share(gardenId, 'Editor@example.test');
  assert.deepEqual((await members(gardenId)).rows, [{ user_id: editor, email: 'Editor@example.test' }]);
  assert.equal((await db.query('select version from public.gardens where id=$1', [gardenId])).rows[0].version, 1);
  await rejectsWith(share(gardenId, 'missing@example.test'), 'P0002');
  await rejectsWith(share(gardenId, 'unconfirmed@example.test'), 'P0002');
  await rejectsWith(share(gardenId, 'owner@example.test'), '22023');
  await rejectsWith(share(gardenId, null), '22023');
});

test('editor sees the shared garden and saves its drafts', async () => {
  await db.as(owner);
  await share(gardenId, 'editor@example.test');
  await db.as(editor);
  assert.deepEqual((await db.query('select id from public.gardens')).rows, [{ id: gardenId }]);
  assert.deepEqual((await db.query('select user_id from public.garden_members')).rows, [{ user_id: editor }]);
  await rejectsWith(db.query('update public.gardens set width_cm=600 where id=$1', [gardenId]), '42501');
  const bed = { id: 'herbs', name: 'Herbs', xCm: 5, yCm: 10, widthCm: 100, lengthCm: 50 };
  const draft = (
    await db.query('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)', [
      gardenId,
      crypto.randomUUID(),
      crypto.randomUUID(),
      'Plan',
      { name: 'Edited', dimensions: { widthCm: 600, lengthCm: 300 }, beds: [bed] },
    ])
  ).rows[0];
  assert.deepEqual(draft.document.beds, [bed]);
  assert.equal(draft.created_by, editor);
  await rejectsWith(
    db.query('select * from public.save_garden_draft($1,$2,null,$3,$4,$5)', [
      privateId,
      crypto.randomUUID(),
      crypto.randomUUID(),
      'Plan',
      draft.document,
    ]),
    '42501',
  );
  await db.as(owner);
  assert.equal((await db.query('select id from public.garden_drafts where garden_id=$1', [gardenId])).rows.length, 1);
});

test("only the owner renames the garden or changes its region; an editor's change is refused, not ignored", async () => {
  const rename = (version, name) =>
    db.query('select name, version from public.save_garden_name($1,$2,$3)', [gardenId, version, name]);
  const relocate = (version, place) =>
    db.query('select location, version from public.save_garden_location($1,$2,$3)', [gardenId, version, place]);
  const piemonte = { ...location, regionCode: 'IT-21', displayName: 'Piemonte' };
  await db.as(owner);
  await share(gardenId, 'editor@example.test');
  await db.as(editor);
  await rejectsWith(rename(1, 'Edited'), '42501');
  await rejectsWith(relocate(1, piemonte), '42501');
  await db.as(outsider);
  await rejectsWith(rename(1, 'Edited'), '42501');
  await db.as(owner);
  assert.deepEqual((await rename(1, 'Renamed')).rows, [{ name: 'Renamed', version: 2 }]);
  await rejectsWith(rename(1, 'Stale'), '40001');
  assert.equal((await relocate(2, piemonte)).rows[0].location.regionCode, 'IT-21');
  await rejectsWith(rename(3, ' '), '23514');
  await db.as(editor);
  for (const change of ["name='Direct'", 'location=location'])
    await rejectsWith(db.query(`update public.gardens set ${change} where id=$1`, [gardenId]), '42501');
});

test(
  'an editor leaves a shared garden, a repeated leave succeeds quietly, and the owner cannot leave',
  { todo: 'red: an editor can leave a shared garden (Stage 4)' },
  async () => {
    const leave = (id) => db.query('select public.leave_garden($1)', [id]);
    await shareWithDraft();
    await db.as(editor);
    await leave(gardenId);
    assert.equal((await db.query('select id from public.gardens')).rows.length, 0);
    assert.equal((await db.query('select id from public.garden_drafts')).rows.length, 0);
    // The answer was lost and the app asks again.
    await leave(gardenId);
    await rejectsWith(leave(null), '22023');
    await db.as(owner);
    assert.deepEqual((await members(gardenId)).rows, []);
    await rejectsWith(leave(gardenId), '22023');
    assert.equal((await db.query('select id from public.garden_drafts where garden_id=$1', [gardenId])).rows.length, 1);
    await db.as(null, 'anon');
    await rejectsWith(leave(gardenId), '42501');
  },
);

test('editors cannot manage sharing, enumerate users, transfer ownership or change revisions', async () => {
  await shareWithDraft();
  await db.as(editor);
  await rejectsWith(share(gardenId, 'outsider@example.test'), '42501');
  await rejectsWith(unshare(gardenId, editor), '42501');
  await rejectsWith(members(gardenId), '42501');
  await rejectsWith(db.query('select email from auth.users'), '42501');
  await rejectsWith(
    db.query('insert into public.garden_members(garden_id,user_id) values ($1,$2)', [gardenId, outsider]),
    '42501',
  );
  await rejectsWith(db.query('delete from public.garden_members where garden_id=$1', [gardenId]), '42501');
  await rejectsWith(
    db.query('update public.garden_members set user_id=$1 where garden_id=$2', [outsider, gardenId]),
    '42501',
  );
  await rejectsWith(db.query('update public.gardens set owner_id=$1 where id=$2', [editor, gardenId]), '42501');
  await rejectsWith(db.query('update public.gardens set version=100 where id=$1', [gardenId]), '42501');
  await rejectsWith(db.query('delete from public.gardens where id=$1', [gardenId]), '42501');
});

test('outsiders and anonymous clients cannot view or edit shared gardens or use sharing RPCs', async () => {
  await shareWithDraft();
  await db.as(outsider);
  assert.equal((await db.query('select id from public.gardens')).rows.length, 0);
  assert.equal((await db.query('select user_id from public.garden_members')).rows.length, 0);
  assert.equal((await db.query('select id from public.garden_drafts')).rows.length, 0);
  await rejectsWith(db.query('select public.save_garden_name($1,1,$2)', [gardenId, 'Stolen']), '42501');
  await rejectsWith(db.query("update public.gardens set name='Stolen' where id=$1", [gardenId]), '42501');
  await rejectsWith(share(privateId, 'editor@example.test'), '42501');
  await rejectsWith(share(gardenId, 'missing@example.test'), '42501');
  await rejectsWith(unshare(gardenId, editor), '42501');
  await rejectsWith(members(gardenId), '42501');
  await db.as(null, 'anon');
  await rejectsWith(share(gardenId, 'outsider@example.test'), '42501');
  await rejectsWith(members(gardenId), '42501');
  await rejectsWith(unshare(gardenId, editor), '42501');
  await rejectsWith(db.query('select * from public.garden_members'), '42501');
});

test('owner can revoke access immediately and later share again while retaining ownership', async () => {
  await shareWithDraft();
  await db.as(editor);
  assert.equal((await db.query('select id from public.garden_drafts')).rows.length, 1);
  await db.as(owner);
  await unshare(gardenId, editor);
  await unshare(gardenId, editor);
  assert.deepEqual((await members(gardenId)).rows, []);
  await db.as(editor);
  assert.equal((await db.query('select id from public.gardens where id=$1', [gardenId])).rows.length, 0);
  await rejectsWith(db.query('select public.save_garden_name($1,1,$2)', [gardenId, 'Revoked edit']), '42501');
  assert.equal((await db.query('select id from public.garden_drafts')).rows.length, 0);
  assert.equal((await db.query('select user_id from public.garden_members')).rows.length, 0);
  await db.as(owner);
  assert.equal((await db.query('select owner_id from public.gardens where id=$1', [gardenId])).rows[0].owner_id, owner);
  await share(gardenId, 'editor@example.test');
  await db.as(editor);
  assert.equal((await db.query('select id from public.gardens where id=$1', [gardenId])).rows.length, 1);
});
