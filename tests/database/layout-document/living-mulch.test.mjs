import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const admin = '11111111-1111-4111-8111-111111111111';
let db, crop, cultivar, living, gardenId;

// A living-mulch crop and variety, and the administrator's garden; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [admin]: 'admin@example.test' } });
  await seedCatalogue(db);
  const family = (await db.query("insert into public.plant_families(name) values('Family') returning id")).rows[0].id;
  crop = (
    await db.query(
      "insert into public.plant_types(name,family_id,living_mulch_enabled) values('Clover',$1,true) returning id",
      [family],
    )
  ).rows[0].id;
  cultivar = (
    await db.query("insert into public.plant_cultivars(name,plant_type_id) values('White clover',$1) returning id", [
      crop,
    ])
  ).rows[0].id;
  living = (await db.query("select id from public.mulch_categories where code='living'")).rows[0].id;
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [admin]);
  await db.as(admin);
  gardenId = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [admin, 'Living test', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
  return { db, crop, cultivar, living, gardenId };
});

beforeEach(async () => {
  ({ db, crop, cultivar, living, gardenId } = await setup());
  await db.as(admin);
});

afterEach(() => db.close());

// A crop used directly as living mulch: the material is derived from the crop, not a catalogue row.
const material = (variety = false) => ({
  id: `living:${variety ? 'cultivar' : 'crop'}:${variety ? cultivar : crop}`,
  name: 'Clover',
  notes: '',
  version: 1,
  categoryId: living,
  categoryCode: 'living',
  plantTypeId: crop,
  cultivarId: variety ? cultivar : null,
});

const scene = (m, layerId = 'layer') => ({
  name: 'Living test',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [
    {
      id: 'bed',
      name: 'Bed',
      xCm: 0,
      yCm: 0,
      widthCm: 100,
      lengthCm: 100,
      areaPlan: {
        version: 6,
        respectAreaSpacing: false,
        areas: [
          {
            id: 'area',
            name: '',
            xCm: 0,
            yCm: 0,
            widthCm: 100,
            lengthCm: 100,
            kind: 'unplanted',
            purpose: 'crop',
            prepared: true,
            mulch: [{ id: layerId, material: m }],
          },
        ],
      },
    },
  ],
});

const save = async (document, draftId = crypto.randomUUID(), version = null, title = 'Plan') =>
  (
    await db.query('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      gardenId,
      draftId,
      version,
      crypto.randomUUID(),
      title,
      document,
    ])
  ).rows[0];

const enable = (table, id, enabled) =>
  db.query(`update public.${table} set living_mulch_enabled=$1 where id=$2`, [enabled, id]);

test('derived living material is accepted only while eligible and existing snapshots remain valid', async () => {
  const original = scene(material());
  const draft = await save(original);
  await enable('plant_types', crop, false);
  const renamed = await save(original, draft.id, draft.version, 'Preserved');
  assert.equal(renamed.title, 'Preserved');
  assert.deepEqual(renamed.document, original);
  await rejectsWith(save(original), '23514');
  await rejectsWith(save(scene(material(), 'new-layer'), draft.id, renamed.version), '23514');
  assert.deepEqual(
    (await db.query('select document from public.garden_drafts where id=$1', [draft.id])).rows[0].document,
    original,
  );
  // A living material carries no depth or estimate settings.
  await db.as();
  for (const layer of [{ depthCm: 2 }, { material: { ...material(), estimateMode: 'bulk' } }]) {
    assert.equal(
      (
        await db.query('select private.valid_mulch_layer($1) as valid', [
          { id: 'layer', material: material(), ...layer },
        ])
      ).rows[0].valid,
      false,
    );
  }
});

test('cultivar eligibility follows overrides and prevents forged derived identifiers', async () => {
  await save(scene(material(true)));
  await enable('plant_cultivars', cultivar, false);
  await rejectsWith(save(scene(material(true))), '23514');
  await enable('plant_cultivars', cultivar, true);
  await enable('plant_types', crop, false);
  await save(scene(material(true)));
  await rejectsWith(save(scene({ ...material(true), id: 'living:crop:forged' })), '23514');
  await rejectsWith(save(scene({ ...material(true), id: `living:cultivar:${crypto.randomUUID()}` })), '23514');
});
