import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { functionRow } from '../../support/fixtures/function-rows.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { cappedTables, fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/support/modules/gardens.ts', 'repository');
after(cleanupModules);

const row = {
  id: 'garden-1',
  owner_id: 'owner-1',
  name: 'Kitchen garden',
  width_cm: 500,
  length_cm: 300,
  version: 1,
  updated_at: '2026-01-01',
};

const location = {
  displayName: 'Milano, Lombardia, Italia',
  city: 'Milano',
  countryCode: 'IT',
  regionCode: 'IT-25',
};

const document = { name: row.name, dimensions: { widthCm: 500, lengthCm: 300 }, beds: [], location };

test('creates empty gardens, lists owned and shared gardens through RLS and reloads the garden', async () => {
  const shared = { ...row, id: 'garden-shared', owner_id: 'someone-else' };
  const { requests } = fakeSupabase([{ data: row }, { data: [row, shared] }, { data: [row] }]);
  const created = await repository.createGarden('owner-1', { ...document, name: ' Kitchen garden ' }, row.id);
  assert.equal(created.name, 'Kitchen garden');
  assert.deepEqual(requests[0].body, {
    id: row.id,
    owner_id: 'owner-1',
    name: row.name,
    width_cm: 500,
    length_cm: 300,
    location,
  });
  const gardens = await repository.listGardens();
  assert.equal(gardens.length, 2);
  assert.equal(gardens[1].ownerId, 'someone-else');
  assert.equal(requests[1].url.searchParams.has('owner_id'), false);
  assert.equal(requests[1].url.searchParams.get('order'), 'updated_at.desc,id.asc');
  assert.deepEqual(await repository.loadGarden(created.id), created);
});

test('a garden is created under the id the form made, and a retry whose first answer was lost opens that garden', async () => {
  const { requests } = fakeSupabase([
    { data: row },
    { data: { code: '23505', message: 'duplicate key value' }, status: 409 },
    { data: row },
  ]);
  await repository.createGarden('owner-1', document, row.id);
  assert.equal(requests[0].body.id, row.id);
  const again = await repository.createGarden('owner-1', document, row.id);
  assert.equal(again.id, row.id);
  assert.equal(requests.length, 3);
  assert.equal(requests[2].url.searchParams.get('id'), `eq.${row.id}`);
});

test('validates before sending writes and exposes unknown answers, lost connections and unavailable gardens', async () => {
  const { requests } = fakeSupabase([
    { data: { code: 'PGRST205' }, status: 404 },
    { data: [] },
    { data: { message: 'Unavailable' }, status: 503 },
  ]);
  await assert.rejects(
    repository.createGarden('owner-1', { ...document, dimensions: { widthCm: 12, lengthCm: 300 } }),
    /multiples of 5/,
  );
  assert.equal(requests.length, 0);
  await assert.rejects(repository.listGardens(), /Something went wrong\. Try again\./);
  await assert.rejects(repository.loadGarden(row.id), { kind: 'gone', messageKey: 'editor.gardenGone' });
  // An answer without a code, as a gateway that cannot reach the database gives.
  await assert.rejects(repository.createGarden('owner-1', document), /Could not connect\. Check your connection/);
});

test('manual regions create and update location independently from the layout with revision protection', async () => {
  const region = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
  const city = { ...region, city: 'Milano', displayName: 'Milano, Lombardia' };
  const { requests } = fakeSupabase([
    { data: { ...row, location: region } },
    { data: functionRow('gardens', { id: row.id, version: 2, location: city }) },
    { data: { code: '40001' }, status: 409 },
    { data: { code: '42501' }, status: 403 },
  ]);
  await assert.rejects(repository.createGarden('owner-1', { ...document, location: undefined }), /region/);
  assert.equal(requests.length, 0);
  const created = await repository.createGarden('owner-1', { ...document, location: region });
  assert.deepEqual(created.location, region);
  const saved = await repository.saveGardenLocation(created, city);
  assert.deepEqual(saved.location, city);
  assert.equal(requests[1].url.pathname, '/rest/v1/rpc/save_garden_location');
  assert.deepEqual(requests[1].body, { p_garden_id: row.id, p_expected_version: 1, p_location: city });
  await assert.rejects(repository.saveGardenLocation(created, city), (error) => error.kind === 'conflict');
  await assert.rejects(repository.saveGardenLocation(created, city), /Only the garden owner can rename/);
});

test('sharing repository calls scoped RPCs and maps member emails without exposing auth administration', async () => {
  const { requests } = fakeSupabase([
    { data: [functionRow('list_garden_members', { user_id: 'editor-1', email: 'editor@example.test' })] },
    { data: null },
    { data: null },
  ]);
  assert.deepEqual(await repository.listGardenMembers(row.id), [{ userId: 'editor-1', email: 'editor@example.test' }]);
  await repository.shareGarden(row.id, ' editor@example.test ');
  await repository.unshareGarden(row.id, 'editor-1');
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/list_garden_members');
  assert.deepEqual(requests[0].body, { p_garden_id: row.id });
  assert.equal(requests[1].url.pathname, '/rest/v1/rpc/share_garden');
  assert.deepEqual(requests[1].body, { p_garden_id: row.id, p_email: 'editor@example.test' });
  assert.equal(requests[2].url.pathname, '/rest/v1/rpc/unshare_garden');
  assert.deepEqual(requests[2].body, { p_garden_id: row.id, p_user_id: 'editor-1' });
});

test('an editor leaves a garden through leave_garden, and an answer without words reads as the unknown text', async () => {
  const { requests } = fakeSupabase([{ data: null }, { data: { code: 'PGRST202' }, status: 404 }]);
  await repository.leaveGarden(row.id);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/leave_garden');
  assert.deepEqual(requests[0].body, { p_garden_id: row.id });
  await assert.rejects(repository.leaveGarden(row.id), /Something went wrong\. Try again\./);
});

test('sharing reports missing accounts, owner-only access and storage failures', async () => {
  fakeSupabase([
    { data: { code: 'P0002' }, status: 404 },
    { data: { code: '42501' }, status: 403 },
    { data: { code: 'PGRST202' }, status: 404 },
    { data: { code: '22023' }, status: 400 },
  ]);
  await assert.rejects(repository.shareGarden(row.id, 'missing@example.test'), /No confirmed account/);
  await assert.rejects(repository.unshareGarden(row.id, 'editor-1'), /Only the garden owner/);
  await assert.rejects(repository.listGardenMembers(row.id), /Something went wrong\. Try again\./);
  await assert.rejects(repository.shareGarden(row.id, 'owner@example.test'), /owner already has access/);
});

test('garden deletion uses the owner-only revision-checked RPC and reports permission and conflict failures', async () => {
  const current = { ...document, id: row.id, ownerId: row.owner_id, version: 7, updatedAt: row.updated_at };
  const { requests } = fakeSupabase([
    { data: null },
    { data: { code: '40001' }, status: 409 },
    { data: { code: '42501' }, status: 403 },
  ]);
  await repository.deleteGarden(current);
  assert.equal(requests[0].method, 'POST');
  assert.ok(requests[0].url.pathname.endsWith('/rpc/delete_garden'));
  assert.deepEqual(requests[0].body, { p_garden_id: row.id, p_expected_version: 7 });
  await assert.rejects(
    repository.deleteGarden(current),
    (error) => error.kind === 'conflict' && /Reload/.test(error.message),
  );
  await assert.rejects(repository.deleteGarden(current), /Only the garden owner/);
});

test('renaming a garden sends the version that was loaded', async () => {
  fakeSupabase([{ data: row }]);
  const current = await repository.loadGarden(row.id);
  const { requests } = fakeSupabase([{ data: functionRow('gardens', { id: row.id, name: 'Orchard', version: 2 }) }]);
  const renamed = await repository.saveGardenName(current, ' Orchard ');
  assert.equal(renamed.version, 2);
  assert.equal(renamed.name, 'Orchard');
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_garden_name');
  assert.deepEqual(requests[0].body, { p_garden_id: row.id, p_expected_version: 1, p_name: 'Orchard' });
});

test('renaming a garden that changed meanwhile is a conflict, and only its owner may rename it', async () => {
  fakeSupabase([{ data: row }]);
  const current = await repository.loadGarden(row.id);
  fakeSupabase([
    { data: { code: '40001' }, status: 409 },
    { data: { code: '42501' }, status: 403 },
    { data: { code: 'P0002' }, status: 404 },
  ]);
  await assert.rejects(repository.saveGardenName(current, 'Orchard'), (error) => error.kind === 'conflict');
  await assert.rejects(repository.saveGardenName(current, 'Orchard'), /Only the garden owner can rename/);
  await assert.rejects(repository.saveGardenName(current, 'Orchard'), /no longer available/);
});

test('the garden list reads every garden past the 1,000 rows of one answer', async () => {
  const gardens = Array.from({ length: 1001 }, (_, index) => ({ ...row, id: `garden-${index}` }));
  fakeSupabase(cappedTables({ gardens }));
  assert.equal((await repository.listGardens()).length, 1001);
});

const red = { todo: 'red: the gardens data module (Stage 6)' };

test('a garden is created without naming its owner: the database takes the person signed in', red, async () => {
  const { requests } = fakeSupabase([{ data: row }]);
  await repository.createGarden(document, row.id);
  assert.deepEqual(requests[0].body, { id: row.id, name: row.name, width_cm: 500, length_cm: 300, location });
});

test('a stored location that fails the check is left out of the garden', red, async () => {
  fakeSupabase([
    {
      data: [
        { ...row, location: { city: 'Milano' } },
        { ...row, id: 'garden-2', location },
      ],
    },
  ]);
  const [unchecked, checked] = await repository.listGardens();
  assert.equal('location' in unchecked, false);
  assert.deepEqual(checked.location, location);
});
