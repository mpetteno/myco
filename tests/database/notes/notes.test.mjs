import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const [owner, editor, outsider] = Array.from({ length: 3 }, () => crypto.randomUUID());
const notesBucket = 'garden-note-images';
const catalogueBucket = 'catalogue-images';
let db;

const row = async (sql, params) => (await db.query(sql, params)).rows[0];

const garden = async () =>
  (
    await row(
      "insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Notebook',500,500,$2) returning id",
      [owner, { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).id;

const share = (gardenId) => db.query("select public.share_garden($1,'editor@example.test')", [gardenId]);

const save = (
  gardenId,
  {
    id = crypto.randomUUID(),
    version = null,
    request = crypto.randomUUID(),
    kind = 'garden',
    target = null,
    bed = null,
    label = null,
    date = '2020-06-05',
    body = 'Checked plants',
    category = null,
    image = null,
  } = {},
) =>
  row('select * from public.save_garden_note($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)', [
    gardenId,
    id,
    version,
    request,
    kind,
    target,
    bed,
    label,
    date,
    'Europe/Rome',
    body,
    category,
    image,
  ]);

const stage = async (gardenId, imageId) =>
  (await row('select public.stage_note_photo($1,$2) as ready', [gardenId, imageId])).ready;

const upload = (path, bucket = notesBucket) =>
  db.query('insert into storage.objects(bucket_id,name) values($1,$2)', [bucket, path]);

const photo = (path, bucket = notesBucket) =>
  row('select name from storage.objects where bucket_id=$1 and name=$2', [bucket, path]);

const stageCatalogue = (id) => row('select public.stage_catalogue_photo($1) as ready', [id]);
const note = (id) => row('select * from public.garden_notes where id=$1', [id]);

const remove = (gardenId, id, version) =>
  db.query('select public.delete_garden_note($1,$2,$3)', [gardenId, id, version]);

// The garden as recorded on a date, written directly: these tests are about notes, not about recording.
const scene = (gardenId, date, beds, composters) =>
  db.query(
    `
  insert into public.garden_records(garden_id,record_date,title,scene,id)
  values($1,$2,'Recorded layout',$3,gen_random_uuid())
`,
    [gardenId, date, { name: 'Notebook', dimensions: { widthCm: 500, lengthCm: 500 }, beds, composters }],
  );

// Three accounts, the catalogue and the owner as its administrator; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({
    users: { [owner]: 'owner@example.test', [editor]: 'editor@example.test', [outsider]: 'outsider@example.test' },
  });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [owner]);
  return { db };
});

beforeEach(async () => ({ db } = await setup()));
afterEach(() => db.close());

test('garden notes allow shared editing, stable retries, and version-checked removal', async () => {
  await db.as(owner);
  const gardenId = await garden();
  await share(gardenId);
  const id = crypto.randomUUID();
  const request = crypto.randomUUID();
  assert.equal((await save(gardenId, { id, request, category: 'growth' })).version, 1);
  assert.equal((await save(gardenId, { id, request, category: 'growth' })).version, 1);
  assert.equal((await row('select version from public.gardens where id=$1', [gardenId])).version, 1);
  await rejectsWith(save(gardenId, { body: '\n\t' }), '23514');
  await rejectsWith(save(gardenId, { date: '2999-01-01' }), 'P4522');
  await rejectsWith(save(gardenId, { category: 'other' }), '23514');
  await db.as(editor);
  assert.equal((await note(id)).category, 'growth');
  assert.equal((await save(gardenId, { id, version: 1, body: 'Editor observation' })).version, 2);
  await rejectsWith(save(gardenId, { id, version: 1 }), '40001');
  await rejectsWith(remove(gardenId, id, 1), '40001');
  await rejectsWith(db.query('delete from public.garden_notes'), '42501');
  await db.as(outsider);
  assert.equal(await note(id), undefined);
  await rejectsWith(save(gardenId), '42501');
  await db.as(null, 'anon');
  await rejectsWith(note(id), '42501');
  await db.as(editor);
  await remove(gardenId, id, 2);
  await remove(gardenId, id, 2);
  assert.equal(await note(id), undefined);
});

test('a note keeps its author and a version, and a repeated request must match it', async () => {
  await db.as(owner);
  const gardenId = await garden();
  await share(gardenId);
  const id = crypto.randomUUID();
  const request = crypto.randomUUID();
  const first = await save(gardenId, { id, request });
  assert.equal(first.version, 1);
  assert.equal(first.author_id, owner);
  assert.equal(first.last_request_actor, owner);
  assert.deepEqual(await save(gardenId, { id, request }), first);
  await rejectsWith(save(gardenId, { id, request, body: 'Other words' }), '22023');
  await db.as(editor);
  await rejectsWith(save(gardenId, { id, request }), '22023');
  const edited = await save(gardenId, { id, version: 1, body: 'Editor observation' });
  assert.deepEqual([edited.version, edited.author_id, edited.last_request_actor], [2, owner, editor]);
});

test('recorded beds, areas and compost bins are valid targets and notes survive removal', async () => {
  await db.as(owner);
  const gardenId = await garden();
  const area = {
    id: 'herb-area',
    name: 'Herbs',
    kind: 'unplanted',
    purpose: 'crop',
    prepared: true,
    mulch: [],
    xCm: 0,
    yCm: 0,
    widthCm: 100,
    lengthCm: 100,
  };
  const bed = {
    id: 'perennial-bed',
    name: 'Perennials',
    xCm: 0,
    yCm: 0,
    widthCm: 100,
    lengthCm: 100,
    areaPlan: { version: 6, respectAreaSpacing: false, areas: [area] },
  };
  const bin = { id: crypto.randomUUID(), name: 'Compost', xCm: 150, yCm: 0, sideCm: 50, shape: 'cube' };
  await db.as(null);
  await scene(gardenId, '2020-06-01', [bed], [bin]);
  await db.as(owner);
  const forBed = { kind: 'bed', target: bed.id, label: bed.name };
  const forArea = { kind: 'area', target: area.id, bed: bed.id, label: 'Perennials › Herbs' };
  const forBin = { kind: 'composter', target: bin.id, label: bin.name };
  for (const target of [forBed, forArea, forBin])
    assert.equal((await save(gardenId, target)).target_label, target.label);
  await rejectsWith(save(gardenId, { ...forArea, bed: 'another-bed' }), 'P4630');
  await rejectsWith(save(gardenId, { ...forBed, target: 'another-bed' }), 'P4630');
  await rejectsWith(save(gardenId, { ...forBin, target: crypto.randomUUID() }), 'P4630');
  await rejectsWith(save(gardenId, { ...forBed, label: null }), '23514');
  await rejectsWith(save(gardenId, { kind: 'garden', label: 'Unexpected' }), '23514');
  const saved = await save(gardenId, forArea);
  await db.as(null);
  await scene(gardenId, '2020-06-02', [], []);
  await db.as(owner);
  await rejectsWith(save(gardenId, forArea), 'P4630');
  const retained = await save(gardenId, { ...forArea, id: saved.id, version: 1, label: 'Should preserve old label' });
  assert.equal(retained.target_label, forArea.label);
  await rejectsWith(save(gardenId, { ...forBed, id: saved.id, version: 2 }), 'P4630');
});

test('photo policies and cleanup preserve committed images and revoke access with garden sharing', async () => {
  await db.as(owner);
  const gardenId = await garden();
  await share(gardenId);
  const first = crypto.randomUUID();
  const path = `${gardenId}/${first}`;
  assert.equal(await stage(gardenId, first), false);
  await db.as(editor);
  await rejectsWith(upload(path), '42501');
  await db.as(owner);
  await rejectsWith(upload(path, catalogueBucket), '42501');
  await upload(path);
  assert.equal(await stage(gardenId, first), true);
  assert.equal(await photo(path), undefined);
  const saved = await save(gardenId, { image: path });
  await db.as(editor);
  assert.equal((await photo(path)).name, path);
  const replacement = crypto.randomUUID();
  const nextPath = `${gardenId}/${replacement}`;
  await stage(gardenId, replacement);
  await rejectsWith(save(gardenId, { id: saved.id, version: 1, image: nextPath }), 'P4631');
  assert.equal((await note(saved.id)).photo_path, path);
  await upload(nextPath);
  const changed = await save(gardenId, { id: saved.id, version: 1, image: nextPath });
  assert.equal(changed.version, 2);
  assert.equal(await photo(path), undefined);
  assert.equal((await photo(nextPath)).name, nextPath);
  await db.as(outsider);
  assert.equal(await photo(nextPath), undefined);
  await rejectsWith(stage(gardenId, first), '42501');
  await db.as(owner);
  await db.query('select public.unshare_garden($1,$2)', [gardenId, editor]);
  await db.as(editor);
  assert.equal(await note(saved.id), undefined);
  assert.equal(await photo(nextPath), undefined);
  await rejectsWith(db.query('select public.claim_expired_photos()'), '42501');
  await rejectsWith(db.query('select public.finish_photo_cleanup($1)', [[nextPath]]), '42501');
  await rejectsWith(db.query('select * from public.photo_uploads'), '42501');
  await db.as(owner);
  await db.query('select public.delete_garden($1,1)', [gardenId]);
  assert.equal(await photo(nextPath), undefined);
  await db.as(null, 'service_role');
  const claim = await db.query('select public.claim_expired_photos() as path');
  assert.deepEqual(new Set(claim.rows.map((item) => item.path)), new Set([path, nextPath]));
  assert.equal((await db.query('select public.claim_expired_photos()')).rows.length, 0);
  // Cleanup is finished only for files that are gone from Storage.
  await db.query('select public.finish_photo_cleanup($1)', [[path, nextPath]]);
  await db.as(null);
  assert.equal(
    (await row("select count(*) from public.photo_uploads where state='retired' and path=any($1)", [[path, nextPath]]))
      .count,
    2,
  );
  await db.query('delete from storage.objects where bucket_id=$1 and name=any($2)', [notesBucket, [path, nextPath]]);
  await db.as(null, 'service_role');
  await db.query('select public.finish_photo_cleanup($1)', [[path, nextPath]]);
  await db.as(null);
  assert.equal(
    (await row('select count(*) from public.photo_uploads where path=any($1)', [[path, nextPath]])).count,
    0,
  );
});

test('a member cannot stage a photo path someone else staged', async () => {
  await db.as(owner);
  const gardenId = await garden();
  await share(gardenId);
  const image = crypto.randomUUID();
  assert.equal(await stage(gardenId, image), false);
  await db.as(editor);
  await rejectsWith(stage(gardenId, image), 'P4631');
});

test('a note photo cannot be uploaded after its staging window closes', async () => {
  await db.as(owner);
  const gardenId = await garden();
  const image = crypto.randomUUID();
  const path = `${gardenId}/${image}`;
  await stage(gardenId, image);
  await db.as(null);
  await db.query("update public.photo_uploads set collect_after=now() - interval '1 second' where path=$1", [path]);
  await db.as(owner);
  await rejectsWith(upload(path), '42501');
});

test('only an attached photo can be retired, and cleanup deletes a photo’s row once its file is gone', async () => {
  await db.as(owner);
  const gardenId = await garden();
  const image = crypto.randomUUID();
  const path = `${gardenId}/${image}`;
  await stage(gardenId, image);
  await db.as(null);
  const current = () => row('select state, collect_after from public.photo_uploads where path=$1', [path]);
  const staged = await current();
  // A staged photo expires on its own.
  await db.query('select private.retire_photo($1)', [path]);
  assert.deepEqual(await current(), staged);
  // A photo waits for cleanup exactly when it is not attached.
  await rejectsWith(db.query("update public.photo_uploads set state='attached' where path=$1", [path]), '23514');
  await db.query("update public.photo_uploads set collect_after=now() - interval '1 second' where path=$1", [path]);
  await db.as(null, 'service_role');
  const claimed = (await db.query('select public.claim_expired_photos() as path')).rows.map((item) => item.path);
  assert.ok(claimed.includes(path));
  await db.query('select public.finish_photo_cleanup($1)', [[path]]);
  await db.as(null);
  assert.equal(await current(), undefined);
});

test('seedbed notes use the current garden crop balance and survive after a group is depleted', async () => {
  await db.as(owner);
  const gardenId = await garden();
  const otherGarden = await garden();
  const plant = { id: 'tomato', name: 'Tomato', cultivarId: 'roma', cultivarName: 'Roma', typeVersion: 1 };
  const stock = { kind: 'seedbed_crop', target: 'tomato:roma', label: 'Tomato Roma' };
  const addEvent = async (date, action, sown, discarded) => {
    const id = crypto.randomUUID();
    await db.as(null);
    await db.query(
      `insert into public.garden_activities(id,garden_id,activity_type,planned_date,title,status,
      completed_date,last_request_id,seedbed_plan,planned_snapshot,source_draft_version)
      values($1,$2,$3,$4,'Seedbed stock','completed',$4,$1,$5,$6, case when $6::jsonb is null then null else 1 end)`,
      [
        id,
        gardenId,
        action,
        date,
        action === 'seedbed_discard'
          ? null
          : JSON.stringify([{ crop: plant, buffer: sown, planned: sown, sources: [] }]),
        action === 'seedbed_discard'
          ? null
          : { name: 'Notebook', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [] },
      ],
    );
    await db.query(
      `insert into public.garden_seedbed_events(id,garden_id,activity_id,event_date,kind,notes,changes)
      values($1,$2,$1,$3,$4,'',$5)`,
      [id, gardenId, date, action, JSON.stringify([{ crop: plant, sown, transplanted: 0, lost: 0, discarded }])],
    );
    await db.as(owner);
  };

  assert.equal((await save(gardenId, { kind: 'seedbed' })).target_kind, 'seedbed');
  await rejectsWith(save(gardenId, stock), 'P4630');
  await addEvent('2020-06-01', 'seedbed_sowing', 8, 0);
  await rejectsWith(save(otherGarden, stock), 'P4630');
  await rejectsWith(save(gardenId, { ...stock, target: 'tomato' }), 'P4630');
  const entry = await save(gardenId, stock);
  await addEvent('2020-06-02', 'seedbed_discard', 0, 8);
  await rejectsWith(save(gardenId, stock), 'P4630');
  const retained = await save(gardenId, { ...stock, id: entry.id, version: 1, label: 'Changed label' });
  assert.equal(retained.target_label, stock.label);
});

test('catalogue photo uploads are admin-only, stay private before attachment, and are retired on replacement and removal', async () => {
  await db.as(null);
  assert.equal((await row('select public from storage.buckets where id=$1', [catalogueBucket])).public, false);
  const category = await row("insert into public.product_categories(name) values('Photo test category') returning id");
  const family = await row("insert into public.plant_families(name) values('Photo test family') returning id");
  const crop = await row("insert into public.crops(name,family_id) values('Photo test crop',$1) returning id,version", [
    family.id,
  ]);
  const uploadCatalogue = (path) => upload(path, catalogueBucket);
  const cataloguePhoto = (path) => photo(path, catalogueBucket);
  const first = crypto.randomUUID();
  const firstPath = `catalogue/${first}`;

  await db.as(editor);
  await rejectsWith(stageCatalogue(first), '42501');
  await db.as(owner);
  assert.equal((await stageCatalogue(first)).ready, false);
  await db.as(editor);
  await rejectsWith(uploadCatalogue(firstPath), '42501');
  await db.as(owner);
  await rejectsWith(upload(firstPath), '42501');
  await uploadCatalogue(firstPath);
  assert.equal((await stageCatalogue(first)).ready, true);
  assert.equal(await cataloguePhoto(firstPath), undefined);

  const cultivar = await row(
    "insert into public.plant_cultivars(name,crop_id,photo_path) values('Photo cultivar',$1,$2) returning id,version",
    [crop.id, firstPath],
  );
  await db.as(editor);
  assert.equal((await cataloguePhoto(firstPath)).name, firstPath);
  await db.as(null, 'anon');
  assert.equal(await cataloguePhoto(firstPath), undefined);

  await db.as(owner);
  const replacement = crypto.randomUUID();
  const replacementPath = `catalogue/${replacement}`;
  await stageCatalogue(replacement);
  const details = {
    name: 'Updated cultivar',
    notes: '',
    plant_spacing_cm: null,
    row_spacing_cm: null,
    border_distance_cm: null,
    living_mulch_enabled: null,
    moon_preference: null,
  };
  const saveCultivar = (photoPath) =>
    db.query('select public.save_crop($1,$2,$3,$4,$5,$6,$7,true)', [
      crop.id,
      cultivar.id,
      cultivar.version,
      crop.version,
      details,
      '[]',
      photoPath,
    ]);
  await rejectsWith(saveCultivar(replacementPath), 'P4631');
  assert.equal(
    (await row('select name from public.plant_cultivars where id=$1', [cultivar.id])).name,
    'Photo cultivar',
  );
  await uploadCatalogue(replacementPath);
  await saveCultivar(replacementPath);
  assert.equal(
    (await row('select photo_path from public.plant_cultivars where id=$1', [cultivar.id])).photo_path,
    replacementPath,
  );
  assert.equal(await cataloguePhoto(firstPath), undefined);
  await rejectsWith(
    db.query("insert into public.products(name,category_id,photo_path) values('Cross-use photo',$1,$2)", [
      category.id,
      replacementPath,
    ]),
    'P4631',
  );

  const productPhoto = crypto.randomUUID();
  const productPath = `catalogue/${productPhoto}`;
  await stageCatalogue(productPhoto);
  await uploadCatalogue(productPath);
  const product = await row(
    "insert into public.products(name,category_id,photo_path) values('Photo product',$1,$2) returning id",
    [category.id, productPath],
  );
  await db.as(editor);
  assert.equal((await cataloguePhoto(productPath)).name, productPath);
  await db.as(owner);
  await db.query('update public.products set photo_path=null where id=$1', [product.id]);
  assert.equal(await cataloguePhoto(productPath), undefined);
  await db.as(null);
  await db.query('delete from public.plant_cultivars where id=$1', [cultivar.id]);
  assert.equal(
    (
      await row("select count(*) from public.photo_uploads where state='retired' and path=any($1)", [
        [firstPath, replacementPath, productPath],
      ])
    ).count,
    3,
  );
  // Cleanup waits until the files are gone from Storage.
  await db.as(null, 'service_role');
  const claimed = (await db.query('select public.claim_expired_photos() as path')).rows.map((item) => item.path);
  assert.deepEqual(
    new Set(claimed.filter((path) => path.startsWith('catalogue/'))),
    new Set([firstPath, replacementPath, productPath]),
  );
  await db.query('select public.finish_photo_cleanup($1)', [claimed]);
  await db.as(null);
  assert.equal((await row('select state from public.photo_uploads where path=$1', [productPath])).state, 'retired');
  await db.query('delete from storage.objects where bucket_id=$1 and name=$2', [catalogueBucket, productPath]);
  await db.as(null, 'service_role');
  await db.query('select public.finish_photo_cleanup($1)', [claimed]);
  await db.as(null);
  assert.equal(await row('select state from public.photo_uploads where path=$1', [productPath]), undefined);
  assert.equal((await row('select state from public.photo_uploads where path=$1', [firstPath])).state, 'retired');
});

test('a note’s date stays within the years the app shows', async () => {
  await db.as(owner);
  const id = crypto.randomUUID();
  await save(await garden(), { id });
  await db.as();
  await rejectsWith(db.query("update public.garden_notes set observed_on = '10000-01-01' where id=$1", [id]), '23514');
});

test(
  'a deleted note stays deleted: a retried create and a later edit answer that it is gone',
  { todo: 'red: a deleted note leaves a trace (Stage 4 review)' },
  async () => {
    await db.as(owner);
    const gardenId = await garden();
    await share(gardenId);
    const id = crypto.randomUUID();
    const request = crypto.randomUUID();
    // The owner's create succeeds but its answer is lost; the editor then deletes the note.
    await save(gardenId, { id, request, body: 'Aphids' });
    await db.as(editor);
    await remove(gardenId, id, 1);
    await db.as(owner);
    await rejectsWith(save(gardenId, { id, request, body: 'Aphids' }), 'P0002');
    await rejectsWith(save(gardenId, { id, version: 1, body: 'Fewer aphids' }), 'P0002');
    assert.equal(await note(id), undefined);
  },
);

test(
  'a note id used in another garden is not yours',
  { todo: 'red: a note is looked up by its id alone (Stage 4 review)' },
  async () => {
    await db.as(owner);
    const [first, second] = [await garden(), await garden()];
    const id = crypto.randomUUID();
    await save(first, { id });
    await rejectsWith(save(second, { id }), '42501');
    await remove(first, id, 1);
    await rejectsWith(save(second, { id }), '42501');
  },
);
