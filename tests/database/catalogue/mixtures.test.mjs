import assert from 'node:assert/strict';
import { test, before, after } from 'node:test';

import { actAs, createDatabase } from '../../support/database.mjs';
import { areaPlan, rows, broadcast, unplanted, plainPlan, plainRows, bed } from '../../support/fixtures/areas.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { planV5 } from '../../support/fixtures/planting.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/areas.ts', 'areas-db');

const admin = '11111111-1111-4111-8111-111111111111',
  reader = '22222222-2222-4222-8222-222222222222';

let db, crop, otherCrop, cultivar, garden;
const asUser = (id) => actAs(db, id);
const sqlError = (promise, code) => assert.rejects(promise, (error) => error.code === code);

before(async () => {
  db = await createDatabase({ users: { [admin]: 'admin@example.test', [reader]: 'reader@example.test' } });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [admin]);
  await asUser(admin);
  const family = (await db.query("insert into public.plant_families(name) values('Family') returning id")).rows[0].id;
  crop = (await db.query("insert into public.plant_types(name,family_id) values('Crop',$1) returning id", [family]))
    .rows[0].id;
  otherCrop = (
    await db.query("insert into public.plant_types(name,family_id) values('Other',$1) returning id", [family])
  ).rows[0].id;
  cultivar = (
    await db.query("insert into public.plant_cultivars(name,plant_type_id) values('Cultivar',$1) returning id", [crop])
  ).rows[0].id;
  await asUser(reader);
  garden = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [reader, 'Garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).rows[0].id;
});

after(async () => {
  await db.close();
  cleanupModules();
});

const composition = () => [
  { plant_type_id: crop, cultivar_id: cultivar, weight_percent: 60 },
  { plant_type_id: otherCrop, cultivar_id: null, weight_percent: 40 },
];

const save = (id = null, version = null, components = composition(), name = 'Mix') =>
  db.query('select public.save_seed_mixture($1,$2,$3,$4) as id', [id, version, { name, notes: '' }, components]);

const serverValid = async (plan) =>
  (await db.query('select private.valid_area_plans($1) as valid', [JSON.stringify([{ ...bed, areaPlan: plan }])]))
    .rows[0].valid;

test('mixtures save atomically, reject stale revisions, invalid totals, duplicate components and mismatched cultivars', async () => {
  await asUser(admin);
  const id = (await save()).rows[0].id;
  assert.equal(
    (await db.query('select count(*)::integer as n from public.seed_mixture_components where mixture_id=$1', [id]))
      .rows[0].n,
    2,
  );
  await save(id, 1);
  await sqlError(save(id, 1), '40001');
  await sqlError(save(id, 2, [composition()[0]]), '23514');
  await sqlError(
    save(id, 2, [
      { ...composition()[0], weight_percent: 50 },
      { ...composition()[0], weight_percent: 50 },
    ]),
    '23505',
  );
  await sqlError(save(id, 2, [{ plant_type_id: otherCrop, cultivar_id: cultivar, weight_percent: 100 }]), '23503');
  assert.equal(
    Number((await db.query('select version from public.seed_mixtures where id=$1', [id])).rows[0].version),
    2,
  );
  assert.equal(
    (
      await db.query(
        'select sum(weight_percent)::integer as total from public.seed_mixture_components where mixture_id=$1',
        [id],
      )
    ).rows[0].total,
    100,
  );
  await sqlError(db.query('select public.remove_cultivar($1,1)', [cultivar]), '23503');
  await actAs(db);
  await sqlError(
    db.query('update public.seed_mixture_components set weight_percent=1 where mixture_id=$1', [id]),
    '23514',
  );
  assert.equal(
    (
      await db.query(
        'select sum(weight_percent)::integer as total from public.seed_mixture_components where mixture_id=$1',
        [id],
      )
    ).rows[0].total,
    100,
  );
});

test('only catalogue admins write mixtures; readers browse and use them, and anonymous users are denied', async () => {
  await asUser(reader);
  await db.query('select * from public.seed_mixtures');
  await db.query('select * from public.seed_mixture_components');
  await sqlError(save(null, null, composition(), 'Forbidden'), '42501');
  for (const table of ['seed_mixtures', 'seed_mixture_components']) {
    await sqlError(db.query(`insert into public.${table} default values`), '42501');
    await sqlError(db.query(`delete from public.${table}`), '42501');
  }
  await actAs(db, null, 'anon');
  await sqlError(db.query('select * from public.seed_mixtures'), '42501');
  await sqlError(save(), '42501');
});

test('client and database agree on area validation for all methods, snapshots, mulch and malformed input', async () => {
  await actAs(db);
  const plant = rows().pattern.plant;
  const cases = [
    { ...areaPlan(rows()), respectAreaSpacing: true },
    areaPlan(broadcast({ purpose: 'crop' })),
    areaPlan(broadcast({ purpose: 'crop', sowing: { kind: 'crop', plant }, densityUnit: 'seeds_m2' })),
    areaPlan(broadcast({ sowing: { kind: 'crop', plant } })),
    areaPlan(broadcast({ purpose: 'crop', sowing: { kind: 'crop', plant } })),
    areaPlan(),
    areaPlan(rows()),
    areaPlan(broadcast()),
    areaPlan(unplanted({ prepared: true })),
    areaPlan(unplanted({ prepared: true, mulch: [{ id: 'layer', material: straw }] })),
    areaPlan(rows({ widthCm: 50 }), broadcast({ id: 'sown', xCm: 50, widthCm: 50 })),
    null,
    {},
    { ...areaPlan(), areas: [null] },
    areaPlan(unplanted()),
    areaPlan(unplanted({ prepared: true, xCm: 1 })),
    areaPlan(unplanted({ prepared: true, purpose: 'wrong' })),
    areaPlan(unplanted({ prepared: true, purpose: 'green_manure' })),
    areaPlan(rows({ plantSpacingCm: 0 })),
    areaPlan(rows({ purpose: 'green_manure' })),
    areaPlan(rows({ plant: null })),
    areaPlan(broadcast({ density: 0 })),
    areaPlan(broadcast({ densityUnit: 'seeds_m2' })),
    areaPlan(broadcast({ sowing: { kind: 'crop', plant: {} } })),
    areaPlan(unplanted({ prepared: true, mulch: [{ id: 'bad', material: {} }] })),
    areaPlan(unplanted({ prepared: true }), unplanted({ prepared: true, id: 'overlap' })),
    areaPlan(
      unplanted({
        prepared: true,
        mulch: [
          { id: 'same', material: straw },
          { id: 'same', material: straw },
        ],
      }),
    ),
  ];
  let accepted = 0;
  for (const plan of cases) {
    const expected = !model.validateAreaPlan(plan, bed);
    assert.equal(await serverValid(plan), expected, JSON.stringify(plan));
    accepted += expected;
  }
  assert.equal(accepted, 7);
});

test('the database accepts only version 6 area plans', async () => {
  await actAs(db);
  for (const version of [1, 2, 3, 4, 5])
    for (const plan of [plainPlan(plainRows()), areaPlan(rows())])
      assert.equal(await serverValid({ ...plan, version }), false);
  assert.equal(await serverValid(areaPlan(rows())), true);
  for (const key of ['plantingPlan', 'mulchPlan']) {
    const beds = [{ ...bed, areaPlan: areaPlan(unplanted({ prepared: true })), [key]: planV5() }];
    assert.equal(
      (await db.query('select private.valid_area_plans($1) as valid', [JSON.stringify(beds)])).rows[0].valid,
      false,
    );
  }
});

test('area plans are checked when a draft is saved and when it is recorded', async () => {
  await asUser(reader);
  const document = (plan) => ({
    name: 'Garden',
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [{ ...bed, areaPlan: plan }],
  });
  const draftId = crypto.randomUUID();
  const saveDraft = (version, plan) =>
    db.query('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      garden,
      draftId,
      version,
      crypto.randomUUID(),
      'Plan',
      document(plan),
    ]);
  await sqlError(saveDraft(null, areaPlan(broadcast({ density: 0 }))), '22023');
  const draft = (await saveDraft(null, areaPlan(broadcast()))).rows[0];
  const record = (
    await db.query('select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9)', [
      garden,
      draft.id,
      draft.version,
      crypto.randomUUID(),
      crypto.randomUUID(),
      '2026-11-17',
      'Sown green manure',
      'Fixture',
      null,
    ])
  ).rows[0];
  assert.equal(record.scene.beds[0].areaPlan.areas[0].purpose, 'green_manure');
  await actAs(db);
  const invalid = structuredClone(record.scene);
  invalid.beds[0].areaPlan.areas[0].density = 0;
  assert.equal((await db.query('select private.valid_scene($1) as valid', [invalid])).rows[0].valid, false);
  await sqlError(db.query('update public.garden_records set scene=$1 where id=$2', [invalid, record.id]), '23514');
});
