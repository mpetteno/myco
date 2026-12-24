/*
 * What a garden's export and import ask the backend: the photos come with an export and go
 * before an import, under the new garden's id, and a photo storage no longer has does not stop
 * an export while a lost connection does.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const repository = await loadModule('tests/repository/gardens/transfer-modules.ts', 'garden-transfer-repository');

after(cleanupModules);

const { photos, ...rows } = JSON.parse(
  readFileSync(new URL('../../support/fixtures/garden-file-1.json', import.meta.url), 'utf8'),
);

const [photo] = Object.keys(photos);
const pathOf = (request) => request.url.pathname.replace(/^\/(?:rest\/v1|storage\/v1)\//, '');

const saved = {
  id: 'garden-b',
  owner_id: 'owner-a',
  name: 'Kitchen garden',
  width_cm: 500,
  length_cm: 500,
  version: 1,
  updated_at: '2026-12-24T13:00:00Z',
  location: rows.garden.location,
};

test('an export holds the garden’s rows and the photo of each note', async () => {
  const { requests } = fakeSupabase((request) => ({
    data: pathOf(request) === 'rpc/export_garden' ? rows : 'picture',
  }));
  // The fake answers JSON; the type a stored photo comes with is the stored file's.
  const answer = globalThis.__mycoAuthClient.storage.from('garden-note-images');
  globalThis.__mycoAuthClient.storage.from = () =>
    Object.assign(answer, {
      download: async (path) => {
        assert.equal(path, `garden-a/${photo}`);
        return { data: new Blob(['a small photo'], { type: 'image/webp' }), error: null };
      },
    });
  const { text, photosLeftOut } = await repository.exportGarden('garden-a');
  assert.equal(photosLeftOut, 0);
  assert.ok(text.startsWith('{"format":"myco-garden","formatVersion":1,'));
  assert.deepEqual(JSON.parse(text), { ...rows, photos });
  assert.deepEqual(requests[0].body, { p_garden_id: 'garden-a' });
});

test('a photo storage no longer has is left out and counted; its note keeps its words', async () => {
  fakeSupabase((request) =>
    pathOf(request) === 'rpc/export_garden'
      ? { data: rows }
      : { data: { statusCode: '404', error: 'not_found', message: 'Object not found' }, status: 400 },
  );
  const { text, photosLeftOut } = await repository.exportGarden('garden-a');
  assert.equal(photosLeftOut, 1);
  const file = JSON.parse(text);
  assert.deepEqual(file.photos, {});
  assert.deepEqual(
    file.notes,
    rows.notes.map((note) => ({ ...note, photo: null })),
  );
});

test('a photo that gets no answer stops the export, so no file is made without it', async () => {
  fakeSupabase((request) => {
    if (pathOf(request) === 'rpc/export_garden') return { data: rows };
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(repository.exportGarden('garden-a'), { kind: 'offline' });
});

// Answers an import, where storage already has the photo when `stored`.
const answers =
  (stored = false) =>
  (request) => ({
    data: pathOf(request) === 'rpc/import_garden' ? saved : pathOf(request) === 'rpc/stage_import_photo' && stored,
  });

test('an import sends each photo first, then the rows without the photos', async () => {
  const { requests } = fakeSupabase(answers());
  const garden = await repository.importGarden('garden-b', { ...rows, photos });
  assert.deepEqual(requests.map(pathOf), [
    'rpc/stage_import_photo',
    `object/garden-note-images/garden-b/${photo}`,
    'rpc/import_garden',
  ]);
  assert.deepEqual(requests[0].body, { p_garden_id: 'garden-b', p_photo_id: photo });
  assert.equal(requests[2].body.p_garden_id, 'garden-b');
  assert.deepEqual(requests[2].body.p_data, rows);
  assert.deepEqual(
    [garden.id, garden.ownerId, garden.name, garden.beds],
    ['garden-b', 'owner-a', 'Kitchen garden', []],
  );
});

test('an import sent again does not upload a photo already there', async () => {
  const { requests } = fakeSupabase(answers(true));
  await repository.importGarden('garden-b', { ...rows, photos });
  assert.deepEqual(requests.map(pathOf), ['rpc/stage_import_photo', 'rpc/import_garden']);
});

test('the catalogue’s ids are read by kind', async () => {
  const tables = { crops: ['leek'], plant_cultivars: ['blue'], mulch_types: ['straw'], seed_mixtures: [] };
  fakeSupabase((request) => ({ data: tables[pathOf(request)].map((id) => ({ id })) }));
  assert.deepEqual(await repository.loadCatalogueIds(), {
    crops: new Set(['leek']),
    cultivars: new Set(['blue']),
    mulches: new Set(['straw']),
    mixtures: new Set(),
  });
});
