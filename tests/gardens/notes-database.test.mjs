import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { mulchArea, mulchPlan } from '../mulch/fixtures.mjs';
import { installStorageFixture } from './storage-fixture.mjs';

const db = new PGlite();
const [owner, editor, outsider] = Array.from({ length: 3 }, () => crypto.randomUUID());
const migrations = new URL('../../supabase/migrations/', import.meta.url);
const notesBucket = 'garden-note-images';
const catalogueBucket = 'catalogue-images';
const legacyImage = crypto.randomUUID();
const legacyPath = `catalogue/${legacyImage}`;

const row = async (sql, params) => (await db.query(sql, params)).rows[0];
async function asUser(user) {
  await db.exec('reset role; set role authenticated;');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]);
}
const garden = async () => (await row("insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Notebook',500,500,$2) returning id", [owner, { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }])).id;
const share = gardenId => db.query("select public.share_garden($1,'editor@example.test')", [gardenId]);
const save = (gardenId, {
  id = crypto.randomUUID(), revision = null, request = crypto.randomUUID(), kind = 'garden',
  target = null, bed = null, label = null, date = '2020-06-05', body = 'Checked plants',
  category = null, image = null,
} = {}) => row('select * from public.save_garden_note($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
  [gardenId, id, revision, request, kind, target, bed, label, date, 'Europe/Rome', body, category, image]);
const stage = async (gardenId, imageId) => (await row('select public.stage_garden_note_image($1,$2) as ready', [gardenId, imageId])).ready;
const upload = (path, bucket = notesBucket) => db.query('insert into storage.objects(bucket_id,name) values($1,$2)', [bucket, path]);
const photo = (path, bucket = notesBucket) => row('select name from storage.objects where bucket_id=$1 and name=$2', [bucket, path]);
const stageCatalogue = id => row('select public.stage_catalogue_photo($1) as ready', [id]);
const note = id => row('select * from public.garden_notes where id=$1', [id]);
const remove = (gardenId, id, revision) => db.query('select public.delete_garden_note($1,$2,$3)', [gardenId, id, revision]);
const scene = (gardenId, date, beds, composters) => db.query(`
  insert into public.garden_layout_events(garden_id,event_date,title,source_version,snapshot,id)
  values($1,$2,'Recorded layout',1,$3,gen_random_uuid())
`, [gardenId, date, { name: 'Notebook', dimensions: { widthCm: 500, lengthCm: 500 }, beds, composters }]);

before(async () => {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    grant usage on schema auth to authenticated;
    insert into auth.users values ('${owner}','owner@example.test',now(),'{}'),
      ('${editor}','editor@example.test',now(),'{}'), ('${outsider}','outsider@example.test',now(),'{}');`);
  await installStorageFixture(db);
  for (const file of (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort()) {
    if (file === '202611240068_catalogue_photo_bucket.sql') {
      await db.query('insert into public.catalogue_administrators(user_id) values($1)', [owner]);
      const { id } = await row("insert into public.product_categories(name) values('Legacy photo category') returning id");
      await asUser(owner);
      await stageCatalogue(legacyImage);
      await upload(legacyPath);
      await db.query("insert into public.products(name,category_id,photo_path) values('Legacy photo product',$1,$2)", [id, legacyPath]);
      await db.exec('reset role;');
    }
    const sql = await readFile(new URL(file, migrations), 'utf8');
    await db.exec(file.includes('021_') ? `do $migration$ begin
      ${sql.replace(/^begin;\s*/, '').replace(/\s*commit;\s*$/, '')}
      end; $migration$;` : sql);
  }
});
after(() => db.close());

test('garden notes allow shared editing, stable retries, and revision-checked removal', async () => {
  await asUser(owner);
  const gardenId = await garden();
  await share(gardenId);
  const id = crypto.randomUUID();
  const request = crypto.randomUUID();
  assert.equal((await save(gardenId, { id, request, category: 'growth' })).revision, 1);
  assert.equal((await save(gardenId, { id, request, category: 'growth' })).revision, 1);
  assert.equal((await row('select version from public.gardens where id=$1', [gardenId])).version, 1);
  await assert.rejects(save(gardenId, { body: '\n\t' }), { code: '23514' });
  await assert.rejects(save(gardenId, { date: '2999-01-01' }), { code: '22023' });
  await assert.rejects(save(gardenId, { category: 'other' }), { code: '23514' });
  await asUser(editor);
  assert.equal((await note(id)).category, 'growth');
  assert.equal((await save(gardenId, { id, revision: 1, body: 'Editor observation' })).revision, 2);
  await assert.rejects(save(gardenId, { id, revision: 1 }), { code: '40001' });
  await assert.rejects(remove(gardenId, id, 1), { code: '40001' });
  await assert.rejects(db.query('delete from public.garden_notes'), { code: '42501' });
  await asUser(outsider);
  assert.equal(await note(id), undefined);
  await assert.rejects(save(gardenId), { code: '42501' });
  await db.exec('reset role; set role anon;');
  await assert.rejects(note(id), { code: '42501' });
  await asUser(editor);
  await remove(gardenId, id, 2);
  await remove(gardenId, id, 2);
  assert.equal(await note(id), undefined);
});

test('recorded beds, legacy areas and compost bins are valid targets and notes survive removal', async () => {
  await asUser(owner);
  const gardenId = await garden();
  const bed = { id: 'legacy-bed', name: 'Perennials', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100,
    mulchPlan: mulchPlan({ areas: [mulchArea({ id: 'legacy-area', name: 'Herbs', lengthCm: 100 })] }) };
  const bin = { id: crypto.randomUUID(), name: 'Compost', xCm: 150, yCm: 0, sideCm: 50, shape: 'cube' };
  await db.exec('reset role;');
  await scene(gardenId, '2020-06-01', [bed], [bin]);
  await asUser(owner);
  const forBed = { kind: 'bed', target: bed.id, label: bed.name };
  const forArea = { kind: 'area', target: 'legacy-area', bed: bed.id, label: 'Perennials › Herbs' };
  const forBin = { kind: 'composter', target: bin.id, label: bin.name };
  for (const target of [forBed, forArea, forBin]) assert.equal((await save(gardenId, target)).target_label, target.label);
  await assert.rejects(save(gardenId, { ...forArea, bed: 'another-bed' }), { code: 'P4630' });
  const saved = await save(gardenId, forArea);
  await db.exec('reset role;');
  await scene(gardenId, '2020-06-02', [], []);
  await asUser(owner);
  await assert.rejects(save(gardenId, forArea), { code: 'P4630' });
  const retained = await save(gardenId, { ...forArea, id: saved.id, revision: 1, label: 'Should preserve old label' });
  assert.equal(retained.target_label, forArea.label);
});

test('photo policies and cleanup preserve committed images and revoke access with garden sharing', async () => {
  await asUser(owner);
  const gardenId = await garden();
  await share(gardenId);
  const first = crypto.randomUUID();
  const path = `${gardenId}/${first}`;
  assert.equal(await stage(gardenId, first), false);
  await asUser(editor);
  await assert.rejects(upload(path), { code: '42501' });
  await asUser(owner);
  await assert.rejects(upload(path, catalogueBucket), { code: '42501' });
  await upload(path);
  assert.equal(await stage(gardenId, first), true);
  assert.equal(await photo(path), undefined);
  const saved = await save(gardenId, { image: path });
  await asUser(editor);
  assert.equal((await photo(path)).name, path);
  const replacement = crypto.randomUUID();
  const nextPath = `${gardenId}/${replacement}`;
  await stage(gardenId, replacement);
  await assert.rejects(save(gardenId, { id: saved.id, revision: 1, image: nextPath }), { code: 'P4631' });
  assert.equal((await note(saved.id)).image_path, path);
  await upload(nextPath);
  const changed = await save(gardenId, { id: saved.id, revision: 1, image: nextPath });
  assert.equal(changed.revision, 2);
  assert.equal(await photo(path), undefined);
  assert.equal((await photo(nextPath)).name, nextPath);
  await asUser(outsider);
  assert.equal(await photo(nextPath), undefined);
  await assert.rejects(stage(gardenId, first), { code: '42501' });
  await asUser(owner);
  await db.query('select public.unshare_garden($1,$2)', [gardenId, editor]);
  await asUser(editor);
  assert.equal(await note(saved.id), undefined);
  assert.equal(await photo(nextPath), undefined);
  await assert.rejects(db.query('select public.claim_garden_note_images()'), { code: '42501' });
  await asUser(owner);
  await db.query('select public.delete_garden($1,1)', [gardenId]);
  assert.equal(await photo(nextPath), undefined);
  await db.exec('reset role; set role service_role;');
  const claim = await db.query('select public.claim_garden_note_images() as path');
  assert.deepEqual(new Set(claim.rows.map(item => item.path)), new Set([path, nextPath]));
  assert.equal((await db.query('select public.claim_garden_note_images()')).rows.length, 0);
  await db.exec('reset role;');
  await db.query('delete from storage.objects where bucket_id=$1 and name=any($2)', [notesBucket, [path, nextPath]]);
  await db.exec('set role service_role;');
  await db.query('select public.finish_garden_note_images($1)', [[path, nextPath]]);
  await db.exec('reset role;');
  assert.equal((await row("select count(*) from public.garden_note_images where state='cleaned' and garden_id=$1", [gardenId])).count, 2);
});

test('seedbed notes use the current garden crop balance and survive after a group is depleted', async () => {
  await asUser(owner);
  const gardenId = await garden();
  const otherGarden = await garden();
  const plant = { id: 'tomato', name: 'Tomato', cultivarId: 'roma', cultivarName: 'Roma', typeVersion: 1 };
  const stock = { kind: 'seedbed_crop', target: 'tomato:roma', label: 'Tomato Roma' };
  const addEvent = async (date, action, sown, discarded) => {
    const id = crypto.randomUUID();
    await db.exec('reset role;');
    await db.query(`insert into public.garden_tasks(id,garden_id,activity_type,planned_date,title,status,
      completed_date,last_request_id,last_request_payload,seedbed_plan,planned_snapshot,planned_source_kind,planned_source_version)
      values($1,$2,$3,$4,'Seedbed stock','completed',$4,$1,'[]',$5,$6,
        case when $6::jsonb is null then null else 'working' end, case when $6::jsonb is null then null else 1 end)`,
      [id, gardenId, action === 'discard' ? 'seedbed_discard' : 'seedbed_sowing', date,
        action === 'discard' ? null : JSON.stringify([{ plant, buffer: sown, planned: sown, sources: [] }]),
        action === 'discard' ? null : { name: 'Notebook', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [] }]);
    await db.query(`insert into public.garden_seedbed_events(id,garden_id,task_id,event_date,kind,notes,changes)
      values($1,$2,$1,$3,$4,'',$5)`,
      [id, gardenId, date, action, JSON.stringify([{ plant, sown, transplanted: 0, lost: 0, discarded }])]);
    await asUser(owner);
  };

  assert.equal((await save(gardenId, { kind: 'seedbed' })).target_kind, 'seedbed');
  await assert.rejects(save(gardenId, stock), { code: 'P4630' });
  await addEvent('2020-06-01', 'seedbed_sowing', 8, 0);
  await assert.rejects(save(otherGarden, stock), { code: 'P4630' });
  await assert.rejects(save(gardenId, { ...stock, target: 'tomato' }), { code: 'P4630' });
  const entry = await save(gardenId, stock);
  await addEvent('2020-06-02', 'discard', 0, 8);
  await assert.rejects(save(gardenId, stock), { code: 'P4630' });
  const retained = await save(gardenId, { ...stock, id: entry.id, revision: 1, label: 'Changed label' });
  assert.equal(retained.target_label, stock.label);
});

test('existing catalogue photos remain readable across the bucket move and cleanup waits for removal', async () => {
  await db.exec('reset role;');
  assert.equal((await row('select public from storage.buckets where id=$1', [catalogueBucket])).public, false);
  await asUser(editor);
  assert.equal((await photo(legacyPath)).name, legacyPath);
  assert.equal(await photo(legacyPath, catalogueBucket), undefined);
  await assert.rejects(db.query('select public.list_legacy_catalogue_photos()'), { code: '42501' });
  await asUser(owner);
  assert.equal((await stageCatalogue(legacyImage)).ready, true);

  await db.exec('reset role; set role service_role;');
  assert.deepEqual((await db.query('select public.list_legacy_catalogue_photos() as path')).rows, [{ path: legacyPath }]);
  await db.exec('reset role;');
  // Simulate the metadata change made by the Storage move API.
  await db.query('update storage.objects set bucket_id=$1 where bucket_id=$2 and name=$3', [catalogueBucket, notesBucket, legacyPath]);
  await db.exec('set role service_role;');
  assert.equal((await db.query('select public.list_legacy_catalogue_photos()')).rows.length, 0);
  await asUser(editor);
  assert.equal(await photo(legacyPath), undefined);
  assert.equal((await photo(legacyPath, catalogueBucket)).name, legacyPath);
  assert.equal((await row("select photo_path from public.products where name='Legacy photo product'")).photo_path, legacyPath);

  await asUser(owner);
  await db.query('update public.products set photo_path=null where photo_path=$1', [legacyPath]);
  assert.equal(await photo(legacyPath, catalogueBucket), undefined);
  await db.exec('reset role; set role service_role;');
  assert.deepEqual((await db.query('select public.claim_garden_note_images() as path')).rows, [{ path: legacyPath }]);
  await db.query('select public.finish_garden_note_images($1)', [[legacyPath]]);
  await db.exec('reset role;');
  assert.equal((await row('select state from public.garden_note_images where path=$1', [legacyPath])).state, 'retired');
  await db.query('delete from storage.objects where bucket_id=$1 and name=$2', [catalogueBucket, legacyPath]);
  await db.exec('set role service_role;');
  await db.query('select public.finish_garden_note_images($1)', [[legacyPath]]);
  await db.exec('reset role;');
  assert.equal((await row('select state from public.garden_note_images where path=$1', [legacyPath])).state, 'cleaned');
});

test('catalogue photo uploads are admin-only, stay private before attachment, and are retired on replacement and removal', async () => {
  await db.exec('reset role;');
  const category = await row("insert into public.product_categories(name) values('Photo test category') returning id");
  const family = await row("insert into public.plant_families(name) values('Photo test family') returning id");
  const crop = await row("insert into public.plant_types(name,family_id) values('Photo test crop',$1) returning id,version", [family.id]);
  const uploadCatalogue = path => upload(path, catalogueBucket);
  const cataloguePhoto = path => photo(path, catalogueBucket);
  const first = crypto.randomUUID();
  const firstPath = `catalogue/${first}`;

  await asUser(editor);
  await assert.rejects(stageCatalogue(first), { code: '42501' });
  await asUser(owner);
  assert.equal((await stageCatalogue(first)).ready, false);
  await asUser(editor);
  await assert.rejects(uploadCatalogue(firstPath), { code: '42501' });
  await asUser(owner);
  await assert.rejects(upload(firstPath), { code: '42501' });
  await uploadCatalogue(firstPath);
  assert.equal((await stageCatalogue(first)).ready, true);
  assert.equal(await cataloguePhoto(firstPath), undefined);

  const cultivar = await row("insert into public.plant_cultivars(name,plant_type_id,photo_path) values('Photo cultivar',$1,$2) returning id,version", [crop.id, firstPath]);
  await asUser(editor);
  assert.equal((await cataloguePhoto(firstPath)).name, firstPath);
  await db.exec('reset role; set role anon;');
  assert.equal(await cataloguePhoto(firstPath), undefined);

  await asUser(owner);
  const replacement = crypto.randomUUID();
  const replacementPath = `catalogue/${replacement}`;
  await stageCatalogue(replacement);
  const details = { name: 'Updated cultivar', notes: '', plant_spacing_cm: null, row_spacing_cm: null,
    border_distance_cm: null, living_mulch_enabled: null, moon_preference: null };
  const saveCultivar = photoPath => db.query('select public.myco_save_cultivar_editor_photo($1,$2,$3,$4,$5,$6,$7)',
    [crop.id, cultivar.id, cultivar.version, crop.version, details, [], photoPath]);
  await assert.rejects(saveCultivar(replacementPath), { code: 'P4631' });
  assert.equal((await row('select name from public.plant_cultivars where id=$1', [cultivar.id])).name, 'Photo cultivar');
  await uploadCatalogue(replacementPath);
  await saveCultivar(replacementPath);
  assert.equal((await row('select photo_path from public.plant_cultivars where id=$1', [cultivar.id])).photo_path, replacementPath);
  assert.equal(await cataloguePhoto(firstPath), undefined);
  await assert.rejects(db.query("insert into public.products(name,category_id,photo_path) values('Cross-use photo',$1,$2)",
    [category.id, replacementPath]), { code: 'P4631' });

  const productPhoto = crypto.randomUUID();
  const productPath = `catalogue/${productPhoto}`;
  await stageCatalogue(productPhoto);
  await uploadCatalogue(productPath);
  const product = await row("insert into public.products(name,category_id,photo_path) values('Photo product',$1,$2) returning id", [category.id, productPath]);
  await asUser(editor);
  assert.equal((await cataloguePhoto(productPath)).name, productPath);
  await asUser(owner);
  await db.query('update public.products set photo_path=null where id=$1', [product.id]);
  assert.equal(await cataloguePhoto(productPath), undefined);
  await db.exec('reset role;');
  await db.query('delete from public.plant_cultivars where id=$1', [cultivar.id]);
  assert.equal((await row("select count(*) from public.garden_note_images where state='retired' and path=any($1)", [[firstPath, replacementPath, productPath]])).count, 3);
});
