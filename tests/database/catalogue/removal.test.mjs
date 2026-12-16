import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { bed } from '../../support/fixtures/planting.mjs';

const admin = '11111111-1111-4111-8111-111111111111',
  reader = '22222222-2222-4222-8222-222222222222';

const location = {
  displayName: 'Milano, Italy',
  city: 'Milano',
  countryCode: 'IT',
  regionCode: 'IT-25',
};

// The catalogue every test starts from, built once; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [admin]: 'admin@example.test', [reader]: 'reader@example.test' } });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [admin]);
  const family = (await db.query("insert into public.plant_families(name) values('Solanaceae') returning id")).rows[0]
    .id;
  const crop = (
    await db.query(
      "insert into public.plant_types(name,family_id,plant_spacing_cm,row_spacing_cm,living_mulch_enabled) values('Tomato',$1,50,80,true) returning *",
      [family],
    )
  ).rows[0];
  const cultivar = (
    await db.query("insert into public.plant_cultivars(name,plant_type_id) values('Datterini',$1) returning *", [
      crop.id,
    ])
  ).rows[0];
  const parentCare = (
    await db.query('insert into public.plant_guidance(plant_type_id,monthly_feed) values($1,true) returning id', [
      crop.id,
    ])
  ).rows[0].id;
  await db.query('insert into public.plant_guidance(plant_type_id,cultivar_id,monthly_feed) values($1,$2,false)', [
    crop.id,
    cultivar.id,
  ]);
  await db.query('insert into public.plant_depths(plant_type_id,cultivar_id,depth_cm) values($1,$2,0.5)', [
    crop.id,
    cultivar.id,
  ]);
  const profile = (await db.query('select id from public.calendar_profiles')).rows[0].id;
  const entry = (
    await db.query(
      "insert into public.plant_calendar_entries(plant_type_id,cultivar_id,calendar_profile_id,activity,planting_method) values($1,$2,$3,'harvest','plant') returning id",
      [crop.id, cultivar.id, profile],
    )
  ).rows[0].id;
  await db.query('insert into public.calendar_windows(calendar_entry_id,start_month,end_month) values($1,6,9)', [
    entry,
  ]);
  const category = (await db.query("select id from public.mulch_categories where code='organic'")).rows[0].id;
  const material = (
    await db.query("insert into public.mulch_types(name,category_id) values('Straw',$1) returning *", [category])
  ).rows[0];
  const loaded = (await db.query('select * from public.plant_cultivars where id=$1', [cultivar.id])).rows[0];
  return { db, crop, cultivar: loaded, material, profile, entry, parentCare, family };
});

// A garden whose draft and record both hold snapshots of the crop, cultivar and material.
async function documents(fixture, areas) {
  const { db, crop, cultivar, material, family } = fixture;
  const plant = {
    id: crop.id,
    name: 'Tomato',
    familyId: family,
    familyName: 'Solanaceae',
    typeVersion: 1,
    familyVersion: 1,
    plantSpacingCm: 50,
    rowSpacingCm: 80,
    borderDistanceCm: 15,
    cultivarId: cultivar.id,
    cultivarName: cultivar.name,
    cultivarVersion: Number(cultivar.version),
  };
  const document = {
    name: 'Garden',
    dimensions: { widthCm: 500, lengthCm: 400 },
    beds: [
      {
        ...bed,
        areaPlan: {
          version: 6,
          respectAreaSpacing: false,
          areas: areas?.(plant) ?? [
            {
              id: 'area-a',
              name: '',
              kind: 'rows',
              purpose: 'crop',
              xCm: 0,
              yCm: 0,
              widthCm: 100,
              lengthCm: 200,
              rowDirection: 'length',
              rowCount: 2,
              rowSpacingCm: 80,
              pattern: { kind: 'single', plant, plantSpacingCm: 50 },
              mulch: [
                {
                  id: 'layer',
                  material: {
                    id: material.id,
                    name: material.name,
                    notes: material.notes,
                    version: Number(material.version),
                  },
                },
              ],
            },
          ],
        },
      },
    ],
  };
  await db.as(reader);
  const garden = (
    await db.query(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,400,$3) returning id',
      [reader, document.name, location],
    )
  ).rows[0].id;
  const draft = (
    await db.query('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      garden,
      crypto.randomUUID(),
      null,
      crypto.randomUUID(),
      'Plan',
      document,
    ])
  ).rows[0];
  await db.query("select public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
    garden,
    draft.id,
    draft.version,
    crypto.randomUUID(),
    crypto.randomUUID(),
    '2026-11-17',
    'Recorded garden',
    '',
    null,
  ]);
  await db.as();
  return { document, draft, plant };
}

async function snapshots(db) {
  await db.as();
  const result = {};
  for (const [table, order] of [
    ['gardens', 'id'],
    ['garden_drafts', 'id'],
    ['garden_records', 'id'],
  ])
    result[table] = (await db.query(`select to_jsonb(t) as record from public.${table} t order by ${order}`)).rows;
  assert.equal(result.garden_records.length, result.gardens.length);
  return result;
}

test('only admins can use removal RPCs; anonymous and direct deletes are denied, including after revocation', async () => {
  const { db, cultivar, material } = await setup();
  try {
    await db.as(reader);
    await rejectsWith(db.query('select public.delete_cultivar($1,$2)', [cultivar.id, cultivar.version]), '42501');
    await rejectsWith(db.query('select public.delete_mulch_type($1,$2)', [material.id, material.version]), '42501');
    await db.as(admin);
    await rejectsWith(db.query('delete from public.plant_cultivars where id=$1', [cultivar.id]), '42501');
    await rejectsWith(db.query('delete from public.mulch_types where id=$1', [material.id]), '42501');
    await rejectsWith(
      db.query('select public.delete_cultivar($1,$2)', [cultivar.id, Number(cultivar.version) + 1]),
      '40001',
    );
    await rejectsWith(
      db.query('select public.delete_mulch_type($1,$2)', [material.id, Number(material.version) + 1]),
      '40001',
    );
    await db.as(null, 'anon');
    await rejectsWith(db.query('select public.delete_cultivar($1,$2)', [cultivar.id, cultivar.version]), '42501');
    await rejectsWith(db.query('select public.delete_mulch_type($1,$2)', [material.id, material.version]), '42501');
    await db.as();
    await db.query('delete from public.catalogue_administrators where user_id=$1', [admin]);
    await db.as(admin);
    await rejectsWith(db.query('select public.delete_cultivar($1,$2)', [cultivar.id, cultivar.version]), '42501');
    await rejectsWith(db.query('select public.delete_mulch_type($1,$2)', [material.id, material.version]), '42501');
    assert.equal((await db.query('select id from public.plant_cultivars where id=$1', [cultivar.id])).rows.length, 1);
    assert.equal((await db.query('select id from public.mulch_types where id=$1', [material.id])).rows.length, 1);
  } finally {
    await db.close();
  }
});

test('removal cleans cultivar-owned guidance atomically and preserves parent guidance and saved snapshots', async () => {
  const fixture = await setup();
  const { db, crop, cultivar, material, profile, entry, parentCare } = fixture;
  try {
    const { document, draft } = await documents(fixture);
    const before = await snapshots(db);
    const materialCount = Number((await db.query('select count(*) from public.mulch_types')).rows[0].count);
    const profileVersion = Number(
      (await db.query('select version from public.calendar_profiles where id=$1', [profile])).rows[0].version,
    );
    await db.as(admin);
    await db.query('select public.delete_mulch_type($1,$2)', [material.id, material.version]);
    await rejectsWith(db.query('select public.delete_mulch_type($1,$2)', [material.id, material.version]), '40001');
    await db.query('select public.delete_cultivar($1,$2)', [cultivar.id, cultivar.version]);
    await rejectsWith(db.query('select public.delete_cultivar($1,$2)', [cultivar.id, cultivar.version]), '40001');
    for (const table of ['plant_cultivars', 'plant_depths', 'plant_calendar_entries', 'calendar_windows'])
      assert.equal((await db.query(`select id from public.${table}`)).rows.length, 0, table);
    assert.equal(Number((await db.query('select count(*) from public.mulch_types')).rows[0].count), materialCount - 1);
    assert.equal((await db.query('select id from public.mulch_types where id=$1', [material.id])).rows.length, 0);
    assert.equal((await db.query('select id from public.plant_guidance')).rows[0].id, parentCare);
    assert.equal((await db.query('select id from public.plant_types')).rows[0].id, crop.id);
    assert.equal(
      Number((await db.query('select version from public.calendar_profiles where id=$1', [profile])).rows[0].version),
      profileVersion + 1,
    );
    assert.equal(
      (await db.query('select id from public.calendar_windows where calendar_entry_id=$1', [entry])).rows.length,
      0,
    );
    assert.deepEqual(await snapshots(db), before);
    assert.equal((await db.query('select private.valid_scene($1) as valid', [document])).rows[0].valid, true);
    await db.as(reader);
    // A draft that still names the removed entries stays editable.
    await db.query('select public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      draft.garden_id,
      draft.id,
      draft.version,
      crypto.randomUUID(),
      'Renamed plan',
      document,
    ]);
  } finally {
    await db.close();
  }
});

test('unexpected foreign-key failures roll back all child cleanup and calendar revisions', async () => {
  const { db, cultivar, profile, entry } = await setup();
  try {
    await db.exec(
      'create table public.future_cultivar_references(cultivar_id uuid references public.plant_cultivars(id));',
    );
    await db.query('insert into public.future_cultivar_references values($1)', [cultivar.id]);
    const profileVersion = (await db.query('select version from public.calendar_profiles where id=$1', [profile]))
      .rows[0].version;
    await db.as(admin);
    await rejectsWith(db.query('select public.delete_cultivar($1,$2)', [cultivar.id, cultivar.version]), '23503');
    assert.equal(
      (await db.query('select id from public.calendar_windows where calendar_entry_id=$1', [entry])).rows.length,
      1,
    );
    assert.equal(
      (await db.query('select id from public.plant_guidance where cultivar_id=$1', [cultivar.id])).rows.length,
      1,
    );
    assert.equal(
      (await db.query('select id from public.plant_depths where cultivar_id=$1', [cultivar.id])).rows.length,
      1,
    );
    assert.equal(
      (await db.query('select version from public.calendar_profiles where id=$1', [profile])).rows[0].version,
      profileVersion,
    );
  } finally {
    await db.close();
  }
});

const removeEntry = (db, kind, row) => db.query(`select public.delete_${kind}($1,$2)`, [row.id, Number(row.version)]);
const fresh = async (db, table, id) => (await db.query(`select * from public.${table} where id=$1`, [id])).rows[0];

test('new removal RPCs deny readers, anonymous callers and stale requests while direct deletes stay unavailable', async () => {
  const { db, crop } = await setup();
  try {
    const kinds = ['plant_family', 'plant_type', 'seed_mixture', 'mulch_category'];
    await db.as(reader);
    for (const kind of kinds) await rejectsWith(removeEntry(db, kind, crop), '42501');
    await db.as(null, 'anon');
    for (const kind of kinds) await rejectsWith(removeEntry(db, kind, crop), '42501');
    await db.as(admin);
    for (const kind of kinds) await rejectsWith(removeEntry(db, kind, { id: crop.id, version: 999999 }), '40001');
    for (const table of ['plant_families', 'plant_types', 'seed_mixtures', 'mulch_categories'])
      await rejectsWith(db.query(`delete from public.${table}`), '42501');
    await db.as();
    await db.query('delete from public.catalogue_administrators where user_id=$1', [admin]);
    await db.as(admin);
    for (const kind of kinds) await rejectsWith(removeEntry(db, kind, crop), '42501');
  } finally {
    await db.close();
  }
});

test('families and mulch categories reject dependencies and remove only unused entries', async () => {
  const { db, crop, family } = await setup();
  try {
    const emptyFamily = (await db.query("insert into public.plant_families(name) values('Empty family') returning *"))
      .rows[0];
    const organic = (await db.query("select * from public.mulch_categories where code='organic'")).rows[0];
    const living = (await db.query("select * from public.mulch_categories where code='living'")).rows[0];
    const synthetic = (await db.query("select * from public.mulch_categories where code='synthetic'")).rows[0];
    await db.as(admin);
    await rejectsWith(removeEntry(db, 'plant_family', await fresh(db, 'plant_families', family)), '23503');
    await rejectsWith(removeEntry(db, 'mulch_category', organic), '23503');
    await assert.rejects(
      removeEntry(db, 'mulch_category', living),
      (error) => error.code === '23503' && /enabled living/.test(error.message),
    );
    await removeEntry(db, 'plant_family', emptyFamily);
    await rejectsWith(removeEntry(db, 'plant_family', emptyFamily), '40001');
    const sheet = (await db.query('select * from public.mulch_types where category_id=$1', [synthetic.id])).rows[0];
    await removeEntry(db, 'mulch_type', sheet);
    await removeEntry(db, 'mulch_category', synthetic);
    assert.equal((await db.query('select id from public.mulch_categories where id=$1', [synthetic.id])).rows.length, 0);
    assert.ok(await fresh(db, 'plant_types', crop.id));
  } finally {
    await db.close();
  }
});

test('crop removal cleans owned guidance and relationships and never changes saved snapshots', async () => {
  const fixture = await setup();
  const { db, crop, cultivar, family, profile } = fixture;
  try {
    await documents(fixture);
    const before = await snapshots(db);
    await db.as(admin);
    await rejectsWith(removeEntry(db, 'plant_type', await fresh(db, 'plant_types', crop.id)), '23503');
    await removeEntry(db, 'cultivar', cultivar);
    await db.as();
    await db.query("insert into public.plant_depths(plant_type_id,planting_method,depth_cm) values($1,'seed',2)", [
      crop.id,
    ]);
    const entry = (
      await db.query(
        "insert into public.plant_calendar_entries(plant_type_id,calendar_profile_id,activity,planting_method) values($1,$2,'harvest','plant') returning id",
        [crop.id, profile],
      )
    ).rows[0];
    await db.query('insert into public.calendar_windows(calendar_entry_id,start_month,end_month) values($1,5,8)', [
      entry.id,
    ]);
    await db.query(
      "insert into public.companion_rules(family_a_id,plant_type_b_id,relationship) values($1,$2,'companion')",
      [family, crop.id],
    );
    await db.query(
      "insert into public.rotation_rules(current_plant_type_id,previous_family_id,relationship) values($1,$2,'avoid_after')",
      [crop.id, family],
    );
    const revision = Number((await fresh(db, 'calendar_profiles', profile)).version);
    await db.as(admin);
    await removeEntry(db, 'plant_type', await fresh(db, 'plant_types', crop.id));
    for (const table of [
      'plant_types',
      'plant_guidance',
      'plant_depths',
      'plant_calendar_entries',
      'calendar_windows',
      'companion_rules',
      'rotation_rules',
    ])
      assert.equal((await db.query(`select id from public.${table}`)).rows.length, 0, table);
    assert.ok(Number((await fresh(db, 'calendar_profiles', profile)).version) > revision);
    assert.deepEqual(await snapshots(db), before);
  } finally {
    await db.close();
  }
});

test('a crop or cultivar takes the rows that describe it along, and removing such a row changes what it describes', async () => {
  const { db, crop, cultivar, profile, entry, parentCare, family } = await setup();
  const version = async (table, id) => Number((await fresh(db, table, id)).version);
  const rows = async (table) => (await db.query(`select id from public.${table}`)).rows.length;
  try {
    // As the superuser, so that only the schema acts: no removal function runs.
    await db.as();
    const profileBefore = await version('calendar_profiles', profile),
      cultivarBefore = await version('plant_cultivars', cultivar.id);
    await db.query('delete from public.plant_calendar_entries where id=$1', [entry]);
    assert.equal(await rows('calendar_windows'), 0);
    assert.ok((await version('calendar_profiles', profile)) > profileBefore, 'the calendar profile');
    assert.ok((await version('plant_cultivars', cultivar.id)) > cultivarBefore, 'the cultivar');
    const cropBefore = await version('plant_types', crop.id);
    await db.query('delete from public.plant_guidance where id=$1', [parentCare]);
    assert.ok((await version('plant_types', crop.id)) > cropBefore, 'the crop');

    // A crop with cultivars stays; without them it goes with its own rows.
    await rejectsWith(db.query('delete from public.plant_types where id=$1', [crop.id]), '23503');
    await db.query('delete from public.plant_cultivars where id=$1', [cultivar.id]);
    await db.query("insert into public.plant_depths(plant_type_id,planting_method,depth_cm) values($1,'seed',2)", [
      crop.id,
    ]);
    await db.query(
      "insert into public.companion_rules(family_a_id,plant_type_b_id,relationship) values($1,$2,'companion')",
      [family, crop.id],
    );
    await db.query(
      "insert into public.rotation_rules(current_plant_type_id,previous_family_id,relationship) values($1,$2,'avoid_after')",
      [crop.id, family],
    );
    await db.query('delete from public.plant_types where id=$1', [crop.id]);
    for (const table of [
      'plant_guidance',
      'plant_depths',
      'plant_calendar_entries',
      'calendar_windows',
      'companion_rules',
      'rotation_rules',
    ])
      assert.equal(await rows(table), 0, table);
  } finally {
    await db.close();
  }
});

test('seed mixtures remove components atomically while saved mixture snapshots and crops remain intact', async () => {
  const fixture = await setup();
  const { db, crop, cultivar } = fixture;
  try {
    await db.exec('begin;');
    const mix = (await db.query("insert into public.seed_mixtures(name) values('Cover mixture') returning *")).rows[0];
    await db.query(
      'insert into public.seed_mixture_components(mixture_id,plant_type_id,cultivar_id,weight_percent,position) values($1,$2,$3,100,0)',
      [mix.id, crop.id, cultivar.id],
    );
    await db.exec('commit;');
    await documents(fixture, (plant) => [
      {
        id: 'cover',
        name: '',
        xCm: 0,
        yCm: 0,
        widthCm: 100,
        lengthCm: 100,
        kind: 'broadcast',
        purpose: 'green_manure',
        density: 5,
        densityUnit: 'g_m2',
        mulch: [],
        sowing: {
          kind: 'mixture',
          mixture: {
            id: mix.id,
            name: mix.name,
            notes: '',
            version: Number(mix.version),
            components: [{ plant, percentage: 100 }],
          },
        },
      },
    ]);
    const before = await snapshots(db);
    await db.as(admin);
    await rejectsWith(removeEntry(db, 'cultivar', await fresh(db, 'plant_cultivars', cultivar.id)), '23503');
    await removeEntry(db, 'seed_mixture', mix);
    assert.equal((await db.query('select id from public.seed_mixture_components')).rows.length, 0);
    assert.ok(await fresh(db, 'plant_types', crop.id));
    assert.deepEqual(await snapshots(db), before);
  } finally {
    await db.close();
  }
});

test('unexpected crop dependencies roll back guidance cleanup', async () => {
  const { db, crop, cultivar } = await setup();
  try {
    await db.as(admin);
    await removeEntry(db, 'cultivar', cultivar);
    await db.as();
    await db.exec('create table public.future_crop_reference(crop_id uuid references public.plant_types(id));');
    await db.query('insert into public.future_crop_reference values($1)', [crop.id]);
    const before = (await db.query('select to_jsonb(g) as row from public.plant_guidance g')).rows;
    await db.as(admin);
    await rejectsWith(removeEntry(db, 'plant_type', await fresh(db, 'plant_types', crop.id)), '23503');
    assert.deepEqual((await db.query('select to_jsonb(g) as row from public.plant_guidance g')).rows, before);
    assert.ok(await fresh(db, 'plant_types', crop.id));
  } finally {
    await db.close();
  }
});

test(
  'an entry removed already: removing it again succeeds quietly, and saving it says it was removed',
  { todo: 'red: each error code means one thing (Stage 4)' },
  async () => {
    const { db, crop, cultivar, material, entry } = await setup();
    try {
      const calendar = (await db.query('select version from public.plant_calendar_entries where id=$1', [entry]))
        .rows[0];
      const components = JSON.stringify([{ plant_type_id: crop.id, cultivar_id: null, weight_percent: 100 }]);
      const details = '{"name":"Spring","notes":""}';
      await db.as(admin);
      const mixtureId = (
        await db.query('select public.save_seed_mixture(null,null,$1,$2) as id', [details, components])
      ).rows[0].id;
      const mixture = (await db.query('select * from public.seed_mixtures where id=$1', [mixtureId])).rows[0];
      for (const [name, row] of [
        ['delete_mulch_type', material],
        ['delete_cultivar', cultivar],
        ['delete_seed_mixture', mixture],
      ]) {
        await db.query(`select public.${name}($1,$2)`, [row.id, row.version]);
        await db.query(`select public.${name}($1,$2)`, [row.id, row.version]);
      }
      const plantType = (await db.query('select version from public.plant_types where id=$1', [crop.id])).rows[0];
      await rejectsWith(
        db.query("select public.save_crop($1,$2,$3,$4,'{}','[]')", [
          crop.id,
          cultivar.id,
          cultivar.version,
          plantType.version,
        ]),
        'P0002',
      );
      await rejectsWith(
        db.query("select public.save_crop($1,null,$2,$2,'{}','[]')", [crypto.randomUUID(), plantType.version]),
        'P0002',
      );
      await rejectsWith(
        db.query('select public.save_seed_mixture($1,$2,$3,$4)', [mixture.id, mixture.version, details, components]),
        'P0002',
      );
      await rejectsWith(
        db.query(`select public.save_catalogue_translations('mulch_types',$1,$2,'[{"locale":"it"}]')`, [
          material.id,
          material.version,
        ]),
        'P0002',
      );
      await db.as(null);
      await rejectsWith(
        db.query(`select private.save_calendar_entry($1,$2,$3,'[]')`, [
          entry,
          calendar.version,
          { plant_type_id: crop.id, cultivar_id: null, activity: 'harvest', planting_method: 'plant', notes: '' },
        ]),
        'P0002',
      );
    } finally {
      await db.close();
    }
  },
);
