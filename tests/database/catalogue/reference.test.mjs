import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const admin = '11111111-1111-4111-8111-111111111111',
  reader = '22222222-2222-4222-8222-222222222222';

let db, family, crop, otherCrop, cultivar, calendar, living, organic;

const location = {
  displayName: 'Milano, Lombardia, Italia',
  city: 'Milano',
  countryCode: 'IT',
  regionCode: 'IT-25',
};

// An administrator, two crops of one family, one of them living mulch, and a cultivar; each test gets its own copy.
const setup = databaseCopies(async () => {
  db = await createDatabase({ users: { [admin]: 'admin@example.test', [reader]: 'reader@example.test' } });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [admin]);
  await db.as(admin);
  family = (await db.query("insert into public.plant_families(name) values('Cucurbitaceae') returning id")).rows[0].id;
  crop = (
    await db.query(
      "insert into public.crops(name,family_id,living_mulch_enabled) values('Watermelon',$1,true) returning id",
      [family],
    )
  ).rows[0].id;
  otherCrop = (await db.query("insert into public.crops(name,family_id) values('Zucchini',$1) returning id", [family]))
    .rows[0].id;
  cultivar = (
    await db.query("insert into public.plant_cultivars(name,crop_id) values('Crimson Sweet',$1) returning id", [crop])
  ).rows[0].id;
  calendar = (await db.query('select id from public.calendar_profiles')).rows[0].id;
  living = (await db.query("select id from public.mulch_categories where code='living'")).rows[0].id;
  organic = (await db.query("select id from public.mulch_categories where code='organic'")).rows[0].id;
  return { db, family, crop, otherCrop, cultivar, calendar, living, organic };
});

beforeEach(async () => ({ db, family, crop, otherCrop, cultivar, calendar, living, organic } = await setup()));

afterEach(() => db.close());

test('new catalogue tables allow authenticated reading, restrict writes and metadata, and deny anonymous access', async () => {
  const tables = [
    'plant_cultivars',
    'plant_guidance',
    'plant_depths',
    'calendar_profiles',
    'calendar_coverage',
    'plant_calendar_entries',
    'calendar_windows',
    'rotation_rules',
    'mulch_categories',
  ];
  // Calendar entries and their windows are written only through save_crop.
  const functionOnly = ['plant_calendar_entries', 'calendar_windows'];
  await db.as(reader);
  for (const table of tables) {
    await db.query(`select * from public.${table}`);
    await rejectsWith(db.query(`insert into public.${table} default values`), '42501');
    assert.equal(
      (
        await db
          .query(
            `update public.${table} set ${table === 'calendar_coverage' ? "country_code='IT'" : table === 'calendar_windows' ? 'start_month=1' : table === 'plant_guidance' ? 'feed_in_planting_hole=true' : table === 'plant_depths' ? 'depth_cm=1' : table === 'plant_calendar_entries' ? "notes='forbidden'" : table === 'rotation_rules' ? "notes='forbidden'" : "name='forbidden'"} returning id`,
          )
          .catch((e) => {
            if (functionOnly.includes(table) && e.code === '42501') return { rows: [] };
            throw e;
          })
      ).rows.length,
      0,
    );
    await rejectsWith(db.query(`delete from public.${table}`), '42501');
  }
  await db.as(admin);
  await rejectsWith(db.query('update public.plant_cultivars set version=99 where id=$1', [cultivar]), '42501');
  await rejectsWith(db.query("update public.plant_calendar_entries set notes='direct write'"), '42501');
  await db.as(null, 'anon');
  for (const table of tables) await rejectsWith(db.query(`select * from public.${table}`), '42501');
});

test('guidance ownership, nullable booleans, revisions and uniqueness are enforced', async () => {
  await db.as(admin);
  const before = Number(
    (await db.query('select version from public.plant_cultivars where id=$1', [cultivar])).rows[0].version,
  );
  await db.query('insert into public.plant_guidance(crop_id,cultivar_id,feed_in_planting_hole) values($1,$2,false)', [
    crop,
    cultivar,
  ]);
  assert.equal(
    (await db.query('select feed_in_planting_hole from public.plant_guidance where cultivar_id=$1', [cultivar])).rows[0]
      .feed_in_planting_hole,
    false,
  );
  assert.equal(
    Number((await db.query('select version from public.plant_cultivars where id=$1', [cultivar])).rows[0].version),
    before + 1,
  );
  await rejectsWith(
    db.query('insert into public.plant_guidance(crop_id,cultivar_id) values($1,$2)', [otherCrop, cultivar]),
    '23503',
  );
  await rejectsWith(
    db.query('insert into public.plant_guidance(crop_id,cultivar_id) values($1,$2)', [crop, cultivar]),
    '23505',
  );
  await rejectsWith(
    db.query("insert into public.plant_cultivars(name,crop_id,border_distance_cm) values('Wrong spacing',$1,12)", [
      crop,
    ]),
    '23514',
  );
});

test('calendar windows are saved atomically, support disjoint and wrapping ranges, protect stale versions and are reached only through save_crop', async () => {
  const details = {
    crop_id: crop,
    cultivar_id: null,
    calendar_profile_id: calendar,
    activity: 'direct_sowing',
    planting_method: 'seed',
    notes: '',
  };
  await db.as(reader);
  await rejectsWith(db.query('select private.save_calendar_entry(null,null,$1,$2)', [details, []]), '42501');
  await db.as(admin);
  await rejectsWith(db.query('select private.save_calendar_entry(null,null,$1,$2)', [details, []]), '42501');
  await db.as();
  let entry = (
    await db.query('select * from private.save_calendar_entry(null,null,$1,$2)', [
      details,
      JSON.stringify([
        { start_month: 2, end_month: 4 },
        { start_month: 10, end_month: 1 },
      ]),
    ])
  ).rows[0];
  assert.deepEqual(
    (await db.query('select start_month,end_month from public.calendar_windows where calendar_entry_id=$1', [entry.id]))
      .rows,
    [{ start_month: 10, end_month: 4 }],
  );
  await db.as(admin);
  await rejectsWith(
    db.query('insert into public.calendar_windows(calendar_entry_id,start_month,end_month) values($1,3,4)', [entry.id]),
    '42501',
  );
  await db.as();
  await rejectsWith(
    db.query('select private.save_calendar_entry($1,$2,$3,$4)', [
      entry.id,
      entry.version,
      details,
      JSON.stringify([{ start_month: 0, end_month: 5 }]),
    ]),
    '23514',
  );
  assert.equal(
    Number(
      (await db.query('select version from public.plant_calendar_entries where id=$1', [entry.id])).rows[0].version,
    ),
    Number(entry.version),
  );
  await db.query('select private.save_calendar_entry($1,$2,$3,$4)', [
    entry.id,
    entry.version,
    details,
    JSON.stringify([]),
  ]);
  await rejectsWith(
    db.query('select private.save_calendar_entry($1,$2,$3,$4)', [entry.id, entry.version, details, JSON.stringify([])]),
    '40001',
  );
  assert.equal(
    (await db.query('select * from public.calendar_windows where calendar_entry_id=$1', [entry.id])).rows.length,
    0,
  );
});

test('rotation rules preserve direction, and no stored material is living mulch', async () => {
  await db.as(admin);
  await db.query(
    "insert into public.rotation_rules(current_crop_id,previous_crop_id,relationship) values($1,$2,'avoid_after'),($2,$1,'favourable_after')",
    [crop, otherCrop],
  );
  assert.equal((await db.query('select * from public.rotation_rules')).rows.length, 2);
  await rejectsWith(
    db.query("insert into public.mulch_types(name,category_id) values('Living cover',$1)", [living]),
    '23514',
  );
  const straw = (
    await db.query("insert into public.mulch_types(name,category_id) values('Straw',$1) returning id", [organic])
  ).rows[0].id;
  await rejectsWith(db.query('update public.mulch_types set category_id=$1 where id=$2', [living, straw]), '23514');
});

test('gardens require a supported region, and revoked living-mulch eligibility preserves existing layers only', async () => {
  await db.as(reader);
  await rejectsWith(
    db.query("insert into public.gardens(owner_id,name,width_cm,length_cm) values($1,'Missing location',100,100)", [
      reader,
    ]),
    '23514',
  );
  await rejectsWith(
    db.query(
      "insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Unsupported',100,100,$2)",
      [reader, { ...location, regionCode: 'IT-82' }],
    ),
    '23514',
  );
  const garden = (
    await db.query(
      "insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'New garden',100,100,$2) returning id",
      [reader, location],
    )
  ).rows[0].id;
  const document = (layerId) => ({
    name: 'New garden',
    dimensions: { widthCm: 100, lengthCm: 100 },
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
              kind: 'unplanted',
              purpose: 'crop',
              prepared: true,
              xCm: 0,
              yCm: 0,
              widthCm: 100,
              lengthCm: 100,
              mulch: [
                {
                  id: layerId,
                  material: {
                    id: `living:cultivar:${cultivar}`,
                    name: 'Living watermelon',
                    notes: '',
                    version: 1,
                    cropId: crop,
                    cultivarId: cultivar,
                  },
                },
              ],
            },
          ],
        },
      },
    ],
  });
  const draftId = crypto.randomUUID();
  const save = (version, layerId) =>
    db.query('select version from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      garden,
      draftId,
      version,
      crypto.randomUUID(),
      'Plan',
      document(layerId),
    ]);
  let version = (await save(null, 'layer')).rows[0].version;
  await db.as(admin);
  await db.query('update public.crops set living_mulch_enabled=false where id=$1', [crop]);
  await db.as(reader);
  version = (await save(version, 'layer')).rows[0].version;
  await rejectsWith(save(version, 'new-layer'), '23514');
  await rejectsWith(
    db.query('select public.save_garden_location(g.id, g.version, null) from public.gardens g where g.id=$1', [garden]),
    '23514',
  );
  await rejectsWith(
    db.query("insert into public.crops(name,family_id) values('Reader cannot edit',$1)", [family]),
    '42501',
  );
});

test("manual region and optional city work for owners; a shared editor's change is refused", async () => {
  const relocate = (id, place) =>
    db.query('select public.save_garden_location(g.id, g.version, $2) from public.gardens g where g.id=$1', [
      id,
      place,
    ]);
  await db.as(reader);
  const region = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
  const garden = (
    await db.query(
      "insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Region only',100,100,$2) returning id",
      [reader, region],
    )
  ).rows[0].id;
  const unshared = (
    await db.query(
      "insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Unshared',100,100,$2) returning id",
      [reader, region],
    )
  ).rows[0].id;
  for (const value of [
    { ...region, regionCode: 'IT-82' },
    { ...region, city: 12 },
    { ...region, city: 'a'.repeat(101) },
    { ...region, latitude: 45, longitude: 9 },
  ]) {
    await rejectsWith(relocate(garden, value), '23514');
  }
  const city = { ...region, city: 'Milano', displayName: 'Milano, Lombardia' };
  await db.as();
  await db.query('insert into public.garden_members(garden_id,user_id) values($1,$2)', [garden, admin]);
  await db.as(admin);
  await rejectsWith(relocate(garden, city), '42501');
  // A catalogue administrator has no additional access to an unshared garden.
  await rejectsWith(db.query('select public.save_garden_location($1,1,$2)', [unshared, city]), '42501');
  await db.as(reader);
  await relocate(garden, city);
  assert.deepEqual(
    (await db.query('select location from public.gardens where id=$1', [garden])).rows[0].location,
    city,
  );
});

test('cultivar relationships enforce endpoint identity, uniqueness, permissions and revisions', async () => {
  await db.as(admin);
  const version = Number(
    (await db.query('select version from public.plant_cultivars where id=$1', [cultivar])).rows[0].version,
  );
  const pair = (
    await db.query(
      "insert into public.companion_rules(crop_a_id,cultivar_b_id,relationship) values($2,$1,'companion') returning id,version",
      [cultivar, otherCrop],
    )
  ).rows[0];
  assert.equal(
    Number((await db.query('select version from public.plant_cultivars where id=$1', [cultivar])).rows[0].version),
    version + 1,
  );
  await rejectsWith(
    db.query("insert into public.companion_rules(crop_a_id,cultivar_b_id,relationship) values($2,$1,'caution')", [
      cultivar,
      otherCrop,
    ]),
    '23505',
  );
  await rejectsWith(
    db.query("insert into public.companion_rules(cultivar_a_id,crop_b_id,relationship) values($2,$1,'caution')", [
      otherCrop,
      cultivar,
    ]),
    '23514',
  );
  await rejectsWith(
    db.query(
      "insert into public.companion_rules(cultivar_a_id,crop_a_id,crop_b_id,relationship) values($1,$2,$3,'caution')",
      [cultivar, crop, otherCrop],
    ),
    '23514',
  );
  await db.query(
    "insert into public.rotation_rules(current_cultivar_id,previous_crop_id,relationship) values($1,$2,'avoid_after')",
    [cultivar, otherCrop],
  );
  await rejectsWith(
    db.query(
      "insert into public.rotation_rules(current_cultivar_id,previous_crop_id,relationship) values($1,$2,'avoid_after')",
      [cultivar, otherCrop],
    ),
    '23505',
  );
  await db.as(reader);
  await rejectsWith(
    db.query("insert into public.companion_rules(crop_a_id,cultivar_b_id,relationship) values($2,$1,'companion')", [
      cultivar,
      crop,
    ]),
    '42501',
  );
  await rejectsWith(
    db.query(
      "insert into public.rotation_rules(current_cultivar_id,previous_crop_id,relationship) values($1,$2,'avoid_after')",
      [cultivar, crop],
    ),
    '42501',
  );
  assert.equal(
    (await db.query("update public.companion_rules set notes='denied' where id=$1 returning id", [pair.id])).rows
      .length,
    0,
  );
  await db.as(admin);
  await db.query("update public.companion_rules set notes='changed' where id=$1 and version=$2", [
    pair.id,
    pair.version,
  ]);
  assert.equal(
    (
      await db.query("update public.companion_rules set notes='stale' where id=$1 and version=$2 returning id", [
        pair.id,
        pair.version,
      ])
    ).rows.length,
    0,
  );
});

test('whole crop and cultivar saves are atomic, revision checked and limited to owned catalogue fields', async () => {
  await db.as(admin);
  await db.exec('begin');
  try {
    const crop = (
      await db.query("insert into public.crops(name,family_id) values('Atomic crop',$1) returning *", [family])
    ).rows[0];
    const variety = (
      await db.query("insert into public.plant_cultivars(name,crop_id) values('Atomic cultivar',$1) returning *", [
        crop.id,
      ])
    ).rows[0];
    const keys = ['name', 'notes', 'plant_spacing_cm', 'row_spacing_cm', 'border_distance_cm', 'living_mulch_enabled'];
    const details = Object.fromEntries(keys.map((key) => [key, variety[key]]));
    const change = (table, details, extra = {}) => ({
      table,
      id: null,
      version: null,
      details,
      remove: false,
      windows: [],
      ...extra,
    });
    const care = {
      crop_id: crop.id,
      cultivar_id: variety.id,
      sun_requirement: null,
      tolerates_shade: null,
      rotation_years: null,
      organic_feed_level: null,
      feed_in_planting_hole: false,
      reduce_water_before_harvest: null,
      stop_water_before_harvest: null,
      watering_notes: 'draft',
    };
    const depth = { crop_id: crop.id, cultivar_id: variety.id, planting_method: 'seed', depth_cm: 2, notes: '' };
    const save = async (details, changes, version = variety.version, cropVersion = crop.version) => {
      await db.exec('savepoint draft_save');
      try {
        const result = await db.query('select public.save_crop($1,$2,$3,$4,$5,$6)', [
          crop.id,
          variety.id,
          version,
          cropVersion,
          details,
          JSON.stringify(changes),
        ]);
        await db.exec('release savepoint draft_save');
        return result;
      } catch (error) {
        await db.exec('rollback to savepoint draft_save; release savepoint draft_save');
        throw error;
      }
    };
    await db.as(reader);
    await rejectsWith(save(details, []), '42501');
    await db.as(admin);
    await rejectsWith(
      save({ ...details, name: 'Must roll back' }, [
        change('plant_guidance', care),
        change('plant_depths', { ...depth, depth_cm: -1 }),
      ]),
      '23514',
    );
    assert.equal(
      (await db.query('select name,version from public.plant_cultivars where id=$1', [variety.id])).rows[0].name,
      variety.name,
    );
    assert.equal(
      (await db.query('select id from public.plant_guidance where cultivar_id=$1', [variety.id])).rows.length,
      0,
    );
    const entry = {
      crop_id: crop.id,
      cultivar_id: variety.id,
      calendar_profile_id: calendar,
      activity: 'direct_sowing',
      planting_method: 'seed',
      notes: '',
    };
    await save({ ...details, name: 'Saved together' }, [
      change('plant_guidance', care),
      change('plant_depths', depth),
      change('plant_calendar_entries', entry, { windows: [{ start_month: 3, end_month: 5 }] }),
      change('companion_rules', {
        family_a_id: null,
        crop_a_id: otherCrop,
        cultivar_a_id: null,
        family_b_id: null,
        crop_b_id: null,
        cultivar_b_id: variety.id,
        relationship: 'companion',
        notes: '',
      }),
      change('rotation_rules', {
        current_family_id: null,
        current_crop_id: null,
        current_cultivar_id: variety.id,
        previous_family_id: null,
        previous_crop_id: otherCrop,
        previous_cultivar_id: null,
        relationship: 'avoid_after',
        notes: '',
      }),
    ]);
    assert.equal(
      (await db.query('select feed_in_planting_hole from public.plant_guidance where cultivar_id=$1', [variety.id]))
        .rows[0].feed_in_planting_hole,
      false,
    );
    assert.equal(
      (await db.query('select name from public.plant_cultivars where id=$1', [variety.id])).rows[0].name,
      'Saved together',
    );
    const calendarEntry = (
      await db.query('select * from public.plant_calendar_entries where cultivar_id=$1', [variety.id])
    ).rows[0];
    assert.equal(
      (await db.query('select * from public.calendar_windows where calendar_entry_id=$1', [calendarEntry.id])).rows
        .length,
      1,
    );
    await rejectsWith(save(details, []), '40001');
    const fresh = (await db.query('select * from public.plant_cultivars where id=$1', [variety.id])).rows[0];
    await rejectsWith(save({ ...details, version: 999 }, [], fresh.version), '22023');
    await rejectsWith(
      save(details, [change('plant_depths', { ...depth, cultivar_id: cultivar })], fresh.version),
      '23514',
    );
    await rejectsWith(
      save(
        details,
        [change('plant_guidance', care, { source_id: '11111111-1111-4111-8111-111111111111', source_version: 1 })],
        fresh.version,
      ),
      'P0002',
    );
    const loadedCare = (await db.query('select * from public.plant_guidance where cultivar_id=$1', [variety.id]))
      .rows[0];
    await rejectsWith(
      save(details, [change('plant_guidance', care, { id: loadedCare.id, version: 0 })], fresh.version),
      '40001',
    );
    const baseDepth = (
      await db.query('insert into public.plant_depths(crop_id,depth_cm) values($1,1) returning *', [crop.id])
    ).rows[0];
    const cropVersion = (await db.query('select version from public.crops where id=$1', [crop.id])).rows[0].version;
    await rejectsWith(
      save(
        details,
        [change('plant_depths', depth, { id: baseDepth.id, version: baseDepth.version })],
        fresh.version,
        cropVersion,
      ),
      '23514',
    );
    await save(
      details,
      [change('plant_calendar_entries', entry, { id: calendarEntry.id, version: calendarEntry.version, remove: true })],
      fresh.version,
      cropVersion,
    );
    assert.equal(
      (await db.query('select id from public.calendar_windows where calendar_entry_id=$1', [calendarEntry.id])).rows
        .length,
      0,
    );
    assert.equal((await db.query('select id from public.plant_depths where id=$1', [baseDepth.id])).rows.length, 1);
    assert.equal(
      (await db.query('select id from public.companion_rules where cultivar_b_id=$1', [variety.id])).rows.length,
      1,
    );
    assert.equal(
      (await db.query('select id from public.rotation_rules where current_cultivar_id=$1', [variety.id])).rows.length,
      1,
    );
    const freshCrop = (await db.query('select * from public.crops where id=$1', [crop.id])).rows[0];
    const cropKeys = [...keys, 'family_id', 'scientific_name'];
    const cropDetails = Object.fromEntries(cropKeys.map((key) => [key, freshCrop[key]]));
    await db.query('select public.save_crop($1,null,$2,$2,$3,$4)', [
      crop.id,
      freshCrop.version,
      { ...cropDetails, name: 'Whole crop saved' },
      JSON.stringify([]),
    ]);
    assert.equal(
      (await db.query('select name from public.crops where id=$1', [crop.id])).rows[0].name,
      'Whole crop saved',
    );
  } finally {
    await db.exec('rollback');
  }
});

test('a crop saved with a stale crop version is refused and left as it was', async () => {
  await db.as(admin);
  const current = (await db.query('select * from public.crops where id=$1', [crop])).rows[0];
  const details = Object.fromEntries(
    [
      'name',
      'notes',
      'family_id',
      'scientific_name',
      'plant_spacing_cm',
      'row_spacing_cm',
      'border_distance_cm',
      'living_mulch_enabled',
    ].map((key) => [key, current[key]]),
  );
  const save = (version, parentVersion) =>
    db.query('select public.save_crop($1,null,$2,$3,$4,$5)', [
      crop,
      version,
      parentVersion,
      { ...details, name: 'Stale edit' },
      JSON.stringify([]),
    ]);
  // The crop's own version, then the parent version every crop editor save also checks.
  await rejectsWith(save(current.version - 1, current.version), '40001');
  await rejectsWith(save(current.version, current.version - 1), '40001');
  const after = (await db.query('select name,version from public.crops where id=$1', [crop])).rows[0];
  assert.deepEqual(after, { name: current.name, version: current.version });
});

test('catalogue moon preferences default, override and clear through the same revision-checked editor', async () => {
  await db.as(admin);
  await db.exec('begin');
  try {
    const read = async (table, id) => (await db.query('select * from public.' + table + ' where id=$1', [id])).rows[0];
    const keys = ['name', 'notes', 'plant_spacing_cm', 'row_spacing_cm', 'border_distance_cm', 'living_mulch_enabled'];
    const payload = (row, fields) => Object.fromEntries(fields.map((key) => [key, row[key]]));
    const save = (row, parent, cultivarId, details) =>
      db.query('select public.save_crop($1,$2,$3,$4,$5,$6)', [
        parent.id,
        cultivarId,
        row.version,
        parent.version,
        details,
        [],
      ]);
    let parent = await read('crops', crop);
    let variety = await read('plant_cultivars', cultivar);
    assert.equal(parent.moon_preference, 'any');
    assert.equal(variety.moon_preference, null);
    await save(parent, parent, null, {
      ...payload(parent, [...keys, 'family_id', 'scientific_name']),
      moon_preference: 'waxing',
    });
    parent = await read('crops', crop);
    assert.equal(parent.moon_preference, 'waxing');

    await save(variety, parent, variety.id, { ...payload(variety, keys), moon_preference: 'waning' });
    variety = await read('plant_cultivars', cultivar);
    assert.equal(variety.moon_preference, 'waning');
    await save(variety, parent, variety.id, payload(variety, keys));
    variety = await read('plant_cultivars', cultivar);
    assert.equal(variety.moon_preference, 'waning', 'a payload without the preference leaves it intact');

    await save(variety, parent, variety.id, { ...payload(variety, keys), moon_preference: null });
    variety = await read('plant_cultivars', cultivar);
    assert.equal(variety.moon_preference, null);
    await rejectsWith(
      save(variety, parent, variety.id, { ...payload(variety, keys), moon_preference: 'full' }),
      '23514',
    );
  } finally {
    await db.exec('rollback');
  }
});

test('formats are lists of names on crops and cultivars, saved by the editor and checked by the tables', async () => {
  await db.as(admin);
  await db.exec('begin');
  try {
    const read = async (table, id) => (await db.query('select * from public.' + table + ' where id=$1', [id])).rows[0];
    const keys = ['name', 'notes', 'plant_spacing_cm', 'row_spacing_cm', 'border_distance_cm', 'living_mulch_enabled'];
    const payload = (row, fields) => Object.fromEntries(fields.map((key) => [key, row[key]]));
    const save = (row, parent, cultivarId, details) =>
      db.query('select public.save_crop($1,$2,$3,$4,$5,$6)', [
        parent.id,
        cultivarId,
        row.version,
        parent.version,
        details,
        [],
      ]);
    let parent = await read('crops', crop);
    let variety = await read('plant_cultivars', cultivar);
    assert.deepEqual([parent.formats, variety.formats], [[], []], 'a list starts empty');
    const cropKeys = [...keys, 'family_id', 'scientific_name'];
    await save(parent, parent, null, { ...payload(parent, cropKeys), formats: ['F1', 'Standard'] });
    parent = await read('crops', crop);
    assert.deepEqual(parent.formats, ['F1', 'Standard']);

    await save(variety, parent, variety.id, { ...payload(variety, keys), formats: ['Grafted'] });
    variety = await read('plant_cultivars', cultivar);
    assert.deepEqual(variety.formats, ['Grafted']);
    await save(variety, parent, variety.id, payload(variety, keys));
    variety = await read('plant_cultivars', cultivar);
    assert.deepEqual(variety.formats, ['Grafted'], 'a payload without the formats leaves them intact');
    await save(variety, parent, variety.id, { ...payload(variety, keys), formats: [] });
    variety = await read('plant_cultivars', cultivar);
    assert.deepEqual(variety.formats, [], 'an empty list takes the crop’s again');

    for (const formats of [
      // The same format twice, whatever its capitals and spaces; an empty one; one too long; too many.
      ['F1', ' f1 '],
      [''],
      ['x'.repeat(101)],
      Array.from({ length: 21 }, (_, index) => `Format ${index}`),
    ]) {
      await db.exec('savepoint bad_formats');
      await rejectsWith(
        db.query('update public.plant_cultivars set formats=$1 where id=$2', [formats, cultivar]),
        '23514',
      );
      await db.exec('rollback to savepoint bad_formats; release savepoint bad_formats');
    }
  } finally {
    await db.exec('rollback');
  }
});

test('the catalogue editor saves or clears seedbed guidance and keeps it when a payload leaves it out', async () => {
  await db.as(admin);
  await db.exec('begin');
  try {
    await db.query('insert into public.plant_guidance (crop_id,cultivar_id) values ($1,$2) on conflict do nothing', [
      crop,
      cultivar,
    ]);
    const read = async () =>
      (await db.query('select * from public.plant_guidance where cultivar_id=$1', [cultivar])).rows[0];
    const save = async (guidance) => {
      const current = await read();
      const owner = (await db.query('select * from public.plant_cultivars where id=$1', [cultivar])).rows[0];
      const parent = (await db.query('select version from public.crops where id=$1', [crop])).rows[0];
      const pick = (row, keys) => Object.fromEntries(keys.map((key) => [key, row[key]]));
      return db.query('select public.save_crop($1,$2,$3,$4,$5,$6)', [
        crop,
        cultivar,
        owner.version,
        parent.version,
        pick(owner, [
          'name',
          'notes',
          'plant_spacing_cm',
          'row_spacing_cm',
          'border_distance_cm',
          'living_mulch_enabled',
        ]),
        [
          {
            table: 'plant_guidance',
            id: current.id,
            version: current.version,
            remove: false,
            windows: [],
            details: {
              ...pick(current, [
                'crop_id',
                'cultivar_id',
                'sun_requirement',
                'tolerates_shade',
                'rotation_years',
                'organic_feed_level',
                'feed_in_planting_hole',
                'reduce_water_before_harvest',
                'stop_water_before_harvest',
                'watering_notes',
              ]),
              ...guidance,
            },
          },
        ],
      ]);
    };
    await save({ seedbed_transplant_min_days: 28, seedbed_transplant_max_days: 35, seedbed_survival_percent: 70 });
    await save({});
    assert.equal(
      (await read()).seedbed_transplant_max_days,
      35,
      'a payload without the optional fields preserves a saved estimate',
    );
    assert.equal((await read()).seedbed_survival_percent, 70);
    await save({
      seedbed_transplant_min_days: null,
      seedbed_transplant_max_days: null,
      seedbed_survival_percent: null,
    });
    assert.equal((await read()).seedbed_transplant_min_days, null);
    assert.equal((await read()).seedbed_survival_percent, null);
    await db.query(
      `insert into public.plant_guidance (crop_id,cultivar_id,seedbed_survival_percent) values ($1,null,95)
      on conflict (crop_id,cultivar_id) do update set seedbed_survival_percent=excluded.seedbed_survival_percent`,
      [crop],
    );
    assert.equal(
      (
        await db.query(
          'select seedbed_survival_percent from public.plant_guidance where crop_id=$1 and cultivar_id is null',
          [crop],
        )
      ).rows[0].seedbed_survival_percent,
      95,
    );
    await save({
      base_compost_kg: 2.5,
      base_manure_kg: 0,
      base_pellets_g: 150,
      succession_days: 14,
      succession_turns: 4,
    });
    await save({});
    const { base_compost_kg, base_manure_kg, base_pellets_g } = await read();
    assert.deepEqual([base_compost_kg, base_manure_kg, base_pellets_g].map(Number), [2.5, 0, 150]);
    assert.deepEqual([(await read()).succession_days, (await read()).succession_turns], [14, 4]);
    await db.exec('savepoint invalid_survival');
    for (const wrong of [
      { succession_days: 0 },
      { succession_days: 121 },
      { succession_turns: 1 },
      { succession_turns: 53 },
    ]) {
      await rejectsWith(save(wrong), '23514');
      await db.exec('rollback to invalid_survival');
    }
    await rejectsWith(save({ base_manure_kg: -1 }), '23514');
    await db.exec('rollback to invalid_survival');
    await rejectsWith(save({ seedbed_survival_percent: 101 }), '23514');
    await db.exec('rollback to invalid_survival');
    await rejectsWith(save({ seedbed_transplant_min_days: 30, seedbed_transplant_max_days: 20 }), '23514');
  } finally {
    await db.exec('rollback');
  }
});

test('administrator revocation immediately blocks guidance RPCs without blocking reading', async () => {
  await db.as();
  await db.query('delete from public.catalogue_administrators where user_id=$1', [admin]);
  await db.as(admin);
  assert.equal(
    (await db.query("update public.plant_cultivars set notes='revoked' where id=$1 returning id", [cultivar])).rows
      .length,
    0,
  );
  await rejectsWith(db.query('insert into public.plant_depths(crop_id,depth_cm) values($1,1)', [crop]), '42501');
  assert.equal((await db.query('select id from public.crops')).rows.length, 2);
});

// Saves the crop `crop` or its `cultivar` with `changes` under a request id.
async function saveCrop({ entry, changes = [], request, name, versions }) {
  const table = entry ? 'plant_cultivars' : 'crops';
  const row = (await db.query(`select * from public.${table} where id=$1`, [entry ?? crop])).rows[0];
  const parent = (await db.query('select version from public.crops where id=$1', [crop])).rows[0];
  const keys = ['name', 'notes', 'plant_spacing_cm', 'row_spacing_cm', 'border_distance_cm', 'living_mulch_enabled'];
  if (!entry) keys.push('family_id', 'scientific_name');
  const details = { ...Object.fromEntries(keys.map((key) => [key, row[key]])), ...(name ? { name } : {}) };
  const answer = await db.query('select public.save_crop($1,$2,$3,$4,$5,$6,null,false,$7) answer', [
    crop,
    entry ?? null,
    versions?.version ?? row.version,
    versions?.cropVersion ?? parent.version,
    details,
    JSON.stringify(changes),
    request,
  ]);
  return answer.rows[0].answer;
}

const depthChange = (values = {}) => ({
  table: 'plant_depths',
  id: null,
  version: null,
  remove: false,
  windows: [],
  details: { crop_id: crop, cultivar_id: cultivar, planting_method: 'seed', depth_cm: 2, notes: '' },
  ...values,
});

test('save_crop answers the versions it wrote, of the entry, its crop and each row', async () => {
  await db.as(admin);
  const calendarChange = {
    ...depthChange(),
    table: 'plant_calendar_entries',
    details: {
      crop_id: crop,
      cultivar_id: cultivar,
      calendar_profile_id: calendar,
      activity: 'harvest',
      planting_method: 'seed',
      notes: '',
    },
    windows: [{ start_month: 4, end_month: 5 }],
  };
  const answer = await saveCrop({
    entry: cultivar,
    changes: [depthChange(), calendarChange],
    request: crypto.randomUUID(),
  });
  const version = async (table, id) =>
    (await db.query(`select version from public.${table} where id=$1`, [id])).rows[0]?.version;
  assert.equal(answer.version, await version('plant_cultivars', cultivar));
  assert.equal(answer.crop_version, await version('crops', crop));
  const [depth, activity] = answer.rows;
  assert.equal(depth.version, await version('plant_depths', depth.id));
  assert.equal(activity.version, await version('plant_calendar_entries', activity.id));

  const next = await saveCrop({
    entry: cultivar,
    changes: [
      depthChange({ id: depth.id, version: depth.version, remove: true }),
      { ...calendarChange, id: activity.id, version: activity.version },
    ],
    request: crypto.randomUUID(),
  });
  assert.equal(next.rows[0], null, 'a row removed has no version');
  assert.deepEqual(next.rows[1], {
    id: activity.id,
    version: await version('plant_calendar_entries', activity.id),
  });
});

test('a crop save sent again under its request id writes nothing and answers the same', async () => {
  await db.as(admin);
  const request = crypto.randomUUID();
  const versions = { version: 1, cropVersion: 1 };
  const current = (await db.query('select version from public.crops where id=$1', [crop])).rows[0].version;
  versions.cropVersion = current;
  versions.version = (
    await db.query('select version from public.plant_cultivars where id=$1', [cultivar])
  ).rows[0].version;
  const press = { entry: cultivar, changes: [depthChange()], request, name: 'Sweeter', versions };
  const first = await saveCrop(press);
  assert.deepEqual(await saveCrop(press), first);
  const depths = await db.query('select id from public.plant_depths where cultivar_id=$1', [cultivar]);
  assert.equal(depths.rows.length, 1);
  const after = await db.query('select version from public.plant_cultivars where id=$1', [cultivar]);
  assert.equal(after.rows[0].version, first.version);

  await rejectsWith(saveCrop({ ...press, name: 'Other words' }), '22023');
  await rejectsWith(saveCrop({ ...press, request: crypto.randomUUID() }), '40001');
});

test("another administrator's request id is not answered with someone's save", async () => {
  await db.query('reset role');
  await db.query('insert into public.catalogue_administrators(user_id) values($1)', [reader]);
  await db.as(admin);
  const request = crypto.randomUUID();
  await saveCrop({ request, name: 'Mine' });
  await db.as(reader);
  await rejectsWith(saveCrop({ request, name: 'Mine' }), '22023');
});
