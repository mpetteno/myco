/*
 * A garden exported and imported: the copy holds what the original does, on the same days and in
 * the same order, and can be worked on; a bad file changes nothing; nobody reaches another
 * person's garden through a file. The browser's part, the file itself, is tested apart.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { activityCalls, editor, id, outsider, owner, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { careRuleId, composterId, fullGarden } from '../../support/fixtures/full-garden.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const app = await loadModule('tests/database/gardens/transfer-modules.ts', 'garden-transfer');

// What each table holds that the file does not carry: the garden's own id, who and which request
// wrote a row, the order columns the rows' own order stands for, and what the database works out.
const request = ['last_request_id', 'last_request_actor', 'last_request_hash'];

const sections = {
  drafts: { table: 'garden_drafts', leftOut: ['garden_id', 'created_by', 'missed_areas', ...request] },
  draftActivities: { table: 'garden_draft_activities', leftOut: ['garden_id', ...request] },
  records: { table: 'garden_records', leftOut: ['garden_id', 'record_order', 'actor_id', 'bed_name', ...request] },
  activities: {
    table: 'garden_activities',
    leftOut: ['garden_id', 'activity_order', 'completed_transplant_count', ...request],
  },
  seedbedEvents: { table: 'garden_seedbed_events', leftOut: ['garden_id', 'event_order'] },
  composterReadings: {
    table: 'garden_composter_readings',
    leftOut: ['garden_id', 'reading_order', 'actor_id', 'request_hash'],
  },
  notes: { table: 'garden_notes', leftOut: ['garden_id', 'author_id', 'photo_path', ...request] },
  careMarks: { table: 'garden_care_marks', leftOut: ['garden_id', 'mark_order', 'actor_id'] },
};

const photoTables = ['garden_work_photos', 'garden_day_photos'];

// Tables of a garden that stay behind: sharing, the calendar link, answers kept for retries,
// recovery copies and the ids of deleted notes.
const staysBehind = [
  'garden_members',
  'garden_calendar_subscriptions',
  'garden_activity_receipts',
  'garden_record_revisions',
  'garden_note_deletions',
];

const orders = {
  garden_drafts: 'created_at, id',
  garden_draft_activities: 'draft_id',
  garden_records: 'record_order',
  garden_activities: 'activity_order',
  garden_seedbed_events: 'event_order',
  garden_composter_readings: 'reading_order',
  garden_notes: 'created_at, body',
  garden_care_marks: 'mark_order',
};

let db, made, file;

const one = async (sql, params, database = db) => (await database.query(sql, params)).rows[0];

const exportGarden = async (garden, database = db) =>
  (await one('select public.export_garden($1) as data', [garden], database)).data;

const importGarden = (garden, data, database = db, zone = 'UTC') =>
  one('select * from public.import_garden($1,$2,$3)', [garden, zone, data], database);

const stage = async (garden, photo, database = db) =>
  (await one('select public.stage_import_photo($1,$2) as ready', [garden, photo], database)).ready;

const upload = (path, database = db) =>
  database.query("insert into storage.objects(bucket_id,name) values('garden-note-images',$1)", [path]);

const photographed = ['notes', 'activities', 'records', 'dayPhotos'];

const photosOf = (data) =>
  photographed.flatMap((section) =>
    (data[section] ?? []).flatMap((row) => [row.photo, ...(row.photos ?? [])]).filter(Boolean),
  );

async function send(garden, photos, database = db) {
  for (const photo of photos) {
    assert.equal(await stage(garden, photo, database), false);
    await upload(`${garden}/${photo}`, database);
  }
}

// What a browser does with a file: the photos first, then everything else.
async function importWhole(data, database = db, garden = id()) {
  await send(garden, photosOf(data), database);
  return importGarden(garden, data, database);
}

const withoutPhotos = (data) => ({
  ...data,
  ...Object.fromEntries(
    photographed.map((section) => [section, data[section].map((row) => ({ ...row, photo: null, photos: [] }))]),
  ),
});

// The rows of every table of a garden, read as the superuser, in the order the app shows them.
async function rowsOf(garden, database = db) {
  await database.as();
  const rows = {};
  for (const [table, order] of Object.entries(orders))
    rows[table] = (
      await database.query(`select to_jsonb(t) as row from public.${table} t where garden_id=$1 order by ${order}`, [
        garden,
      ])
    ).rows.map(({ row }) => row);
  return rows;
}

// Every text in a value, but the id of a mulch layer: it names the layer inside its layout only.
function texts(value) {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => (key === 'id' && 'material' in value ? [] : texts(inner)));
}

// A copy of `value` with each row's id written as its table and place, so two gardens compare.
function named(value, names) {
  if (typeof value === 'string') return names.get(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => named(item, names));
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [
      key,
      key === 'id' && 'material' in value ? inner : named(inner, names),
    ]),
  );
}

// What a garden holds, comparable with its copy's: without what the file leaves out on purpose.
async function contents(garden, database = db) {
  const rows = await rowsOf(garden, database);
  const linked = new Set(rows.garden_activities.map((row) => row.completion_record_id));
  rows.garden_records = rows.garden_records.filter((row) => !row.deleted_at || linked.has(row.id));
  const names = new Map(
    Object.entries(rows).flatMap(([table, list]) => list.map((row, n) => [row.id, `${table} ${n + 1}`])),
  );
  const leftOut = new Map(Object.values(sections).map((section) => [section.table, section.leftOut]));
  return Object.fromEntries(
    Object.entries(rows).map(([table, list]) => [
      table,
      list.map((row) =>
        named(
          Object.fromEntries(
            Object.entries(row).filter(
              // The bed's name and the plant count are worked out again, so they are compared too.
              ([key]) => !leftOut.get(table).includes(key) || ['bed_name', 'completed_transplant_count'].includes(key),
            ),
          ),
          names,
        ),
      ),
    ]),
  );
}

// The calendar, the statistics and the seedbed as the app works them out from the rows.
async function shown(garden, database = db) {
  const rows = await rowsOf(garden, database);
  const activities = rows.garden_activities.map((row) => ({
    ...app.activityFromRow(row),
    completedTransplantCount: row.completed_transplant_count ?? undefined,
  }));
  const records = rows.garden_records.map((row) => ({
    ...app.recordFromRow(row),
    bedName: row.bed_name ?? undefined,
    deleted: !!row.deleted_at,
  }));
  const events = rows.garden_seedbed_events
    .filter((row) => !row.deleted_at)
    .map((row) => ({
      id: row.id,
      activityId: row.activity_id,
      layoutRecordId: row.record_id ?? undefined,
      date: row.event_date,
      kind: row.kind,
      changes: row.changes,
    }));
  const today = '2026-12-31';
  const statistics = app.lifecycleStatistics(today, records, events, activities);
  return {
    calendar: app.combineWork(activities, records, today).map((entry) => ({
      date: entry.date,
      title: entry.title,
      notes: entry.notes,
      status: entry.status,
      type: entry.activityType,
      bed: entry.bedName,
      removed: entry.historyRemoved,
      planned: entry.plannedDate,
    })),
    history: rows.garden_records.filter((row) => !row.deleted_at).map((row) => [row.record_date, row.title, row.scene]),
    garden: { totals: statistics.totals, crops: statistics.crops },
    salad: statistics.forScope('raised', 'salad'),
    tomatoes: statistics.forScope('raised', 'tomatoes'),
    seedbed: app.remainingInSeedbed(events, today),
  };
}

const setup = databaseCopies(async () => {
  const database = await createDatabase({ users });
  await seedCatalogue(database);
  return { db: database, made: await fullGarden(database) };
});

// Another database, as production is to a local stack, with accounts of its own.
const newcomer = id();

const elsewhere = databaseCopies(async () => {
  const database = await createDatabase({ users: { [newcomer]: 'newcomer@example.test' } });
  await seedCatalogue(database);
  return { db: database };
});

beforeEach(async () => {
  ({ db, made } = await setup());
  await db.as(owner);
  // What a download and an upload do to the export.
  file = JSON.parse(JSON.stringify(await exportGarden(made.garden)));
});

afterEach(() => db.close());
after(cleanupModules);

test('a garden with every kind of data comes back the same, beside the original', async () => {
  const original = await contents(made.garden);
  const originalShown = await shown(made.garden);
  assert.ok(Object.values(original).every((rows) => rows.length > 0));
  assert.deepEqual([...new Set(originalShown.calendar.map((entry) => entry.status))].sort(), [
    'cancelled',
    'completed',
    'planned',
  ]);
  assert.equal(originalShown.seedbed[0].count, 10);
  assert.ok(originalShown.garden.totals.harvested && originalShown.garden.totals.transplanted);

  await db.as(owner);
  const garden = await importWhole(file);
  assert.equal(garden.owner_id, owner);
  assert.notEqual(garden.id, made.garden);
  assert.deepEqual(
    [garden.name, garden.width_cm, garden.length_cm, garden.location.city, garden.version],
    ['Kitchen garden', 500, 500, 'Pavia', 1],
  );
  assert.deepEqual(await contents(garden.id), original);
  assert.deepEqual(await shown(garden.id), originalShown);
  assert.deepEqual(await contents(made.garden), original, 'the original does not change');
});

test('a garden comes back the same in another database, owned by the person who imports it', async () => {
  const target = (await elsewhere()).db;
  try {
    await target.as(newcomer);
    const garden = await importWhole(file, target);
    assert.equal(garden.owner_id, newcomer);
    assert.deepEqual(await contents(garden.id, target), await contents(made.garden));
    assert.deepEqual(await shown(garden.id, target), await shown(made.garden));
    // An export of the copy is the same file again, but for its ids, its time and who made what.
    await target.as(newcomer);
    const again = await exportGarden(garden.id, target);
    assert.deepEqual(Object.keys(again), Object.keys(file));
    assert.equal(again.records.length, file.records.length);
  } finally {
    await target.close();
  }
});

test('the file kept as format 2 wrote it is imported, with the texts of its work and the numbers of their areas', async () => {
  const kept = JSON.parse(readFileSync(new URL('../../support/fixtures/garden-file-2.json', import.meta.url), 'utf8'));
  assert.equal(kept.formatVersion, file.formatVersion, 'the format the database writes');
  delete kept.photos;
  const mulch = kept.activities.find(titled('Spread leaves · Area {#}'));
  assert.equal(mulch.area_numbers, '2', 'the file holds the mark in the text and the numbers beside it');
  const copy = await importWhole(kept);
  const { garden_records: records, garden_activities: activities, garden_notes: notes } = await rowsOf(copy.id);
  assert.deepEqual([records.length, activities.length, notes.length], [13, 20, 7]);
  const numbers = (rows) => rows.map((row) => [row.title, row.area_numbers]);
  assert.deepEqual(numbers(activities), numbers(kept.activities));
  assert.deepEqual(numbers(records), numbers(kept.records));
});

test('no id of the original is left in the copy', async () => {
  const garden = await importWhole(file);
  const old = await rowsOf(made.garden);
  const ids = new Set([
    made.garden,
    ...Object.values(old).flatMap((rows) => rows.map((row) => row.id ?? row.draft_id)),
  ]);
  const copy = await rowsOf(garden.id);
  assert.deepEqual(
    texts(copy).filter((value) => ids.has(value) || value.includes(made.garden)),
    [],
  );
});

test('the copy belongs to the person who imports it: their own drafts are theirs, the rest have no author', async () => {
  const garden = await importWhole(file);
  const { garden_drafts: drafts, garden_notes: notes, garden_records: records } = await rowsOf(garden.id);
  assert.deepEqual(
    drafts.map((draft) => draft.created_by),
    [...Array.from({ length: drafts.length - 1 }, () => owner), null],
  );
  assert.equal(notes.find((note) => note.body === 'From a friend').author_id, null);
  assert.ok(notes.filter((note) => note.body !== 'From a friend').every((note) => note.author_id === owner));
  assert.ok(records.every((record) => record.actor_id === owner));
  const members = await db.query('select * from public.garden_members where garden_id=$1', [garden.id]);
  const feed = await db.query('select * from public.garden_calendar_subscriptions where garden_id=$1', [garden.id]);
  assert.deepEqual([members.rows, feed.rows], [[], []]);
});

test('every column of a garden is in the file or left out on purpose', async () => {
  await db.as();
  const columns = async (table) =>
    (
      await db.query(
        `select column_name as name from information_schema.columns
         where table_schema='public' and table_name=$1 order by 1`,
        [table],
      )
    ).rows.map((row) => row.name);
  const tables = (
    await db.query("select tablename as name from pg_tables where schemaname='public' and tablename like 'garden\\_%'")
  ).rows.map((row) => row.name);
  // The photos of work leave with the work they are of, and those of a day in a list by day.
  assert.deepEqual(
    tables.filter((table) => !photoTables.includes(table) && !staysBehind.includes(table)).sort(),
    Object.values(sections)
      .map((section) => section.table)
      .sort(),
    'Export each new table of a garden, or add it to what stays behind.',
  );
  // A photo travels as its id and a person as whether they are the one exporting.
  const added = {
    drafts: ['mine'],
    records: ['mine', 'photos'],
    activities: ['photos'],
    composterReadings: ['mine'],
    notes: ['mine', 'photo'],
    careMarks: ['mine'],
  };
  for (const [section, { table, leftOut }] of Object.entries(sections))
    assert.deepEqual(
      [...Object.keys(file[section][0]), ...leftOut].sort(),
      [...(await columns(table)), ...(added[section] ?? [])].sort(),
      table,
    );
  assert.deepEqual(
    [...Object.keys(file.garden), 'id', 'owner_id', 'version', 'created_at', 'updated_at'].sort(),
    await columns('gardens'),
  );
});

test('a deleted record leaves only with an activity that still shows its words', () => {
  const ids = file.records.map((record) => record.id);
  assert.ok(ids.includes(made.undoneBed) && ids.includes(made.undoneTransplant));
  assert.ok(!ids.includes(made.deletedRecord));
});

test('the copy can be worked on like the original', async () => {
  const garden = await importWhole(file);
  const calls = activityCalls(() => db);
  const draft = await one("select * from public.garden_drafts where garden_id=$1 and document ? 'seedbed'", [
    garden.id,
  ]);
  const info = await calls.review(draft);
  assert.equal(info.related.length, 12);
  const latest = await one(
    `select * from public.garden_records where garden_id=$1 and deleted_at is null
     order by record_date desc, record_order desc limit 1`,
    [garden.id],
  );
  const activity = (title, status = 'planned') =>
    one('select * from public.garden_activities where garden_id=$1 and title=$2 and status=$3', [
      garden.id,
      title,
      status,
    ]);
  const complete = async (row, actual = null) =>
    (
      await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true,$6) as result", [
        garden.id,
        row.id,
        row.version,
        id(),
        latest.record_date,
        actual && JSON.stringify(actual),
      ])
    ).result;
  await complete(await activity('Tie the tomatoes'));
  const planted = await complete(await activity('Transplant tomatoes'), [
    { actual: 1, positions: ['1:0:0'], lost: 0, discarded: 0 },
  ]);
  assert.equal(planted.record.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions.length, 3);
  const { activity: mulched } = await complete(await activity('Spread leaves · Area {#}'));
  assert.equal(mulched.status, 'completed');
  // Deleting the record of an old transplant gives its seedling back.
  const record = await one("select * from public.garden_records where garden_id=$1 and record_date='2026-03-06'", [
    garden.id,
  ]);
  await one('select public.delete_garden_record($1,$2,$3,$4)', [garden.id, record.id, record.version, id()]);
  assert.equal((await shown(garden.id)).seedbed[0].count, 11);

  await db.as(owner);
  const seen = await one(
    `select * from public.garden_records where garden_id=$1 and deleted_at is null
     order by record_date desc, record_order desc limit 1`,
    [garden.id],
  );
  const reading = await one(
    'select id, percent from public.garden_composter_readings where garden_id=$1 order by reading_order desc limit 1',
    [garden.id],
  );
  assert.equal(reading.percent, 60);
  await one(
    `select * from public.record_garden_composter_reading($1,$2,$3,$4,$5,$6,80,(now() at time zone 'UTC')::date,'UTC')`,
    [garden.id, composterId, seen.id, seen.version, reading.id, id()],
  );
  const other = await one('select * from public.garden_drafts where garden_id=$1 and created_by is null', [garden.id]);
  assert.equal((await calls.save(garden.id, other.document, other.id, other.version)).version, other.version + 1);
  await one('select public.delete_garden($1,1)', [garden.id]);
  assert.equal((await one('select count(*)::int as n from public.gardens')).n, 1);
});

test('the photos of an activity and of a harvest come back with them', async () => {
  const garden = await importWhole(file);
  const photos = async (id) =>
    (
      await db.query(
        `select a.title, r.title as record, split_part(w.photo_path, '/', 2) as photo
         from public.garden_work_photos w
         left join public.garden_activities a on a.id = w.activity_id left join public.garden_records r on r.id = w.record_id
         where w.garden_id = $1 order by 1 nulls last, w.photo_order`,
        [id],
      )
    ).rows;
  const copied = await photos(garden.id);
  assert.deepEqual(
    copied.map(({ title, record }) => title ?? record),
    ['Water', 'Water', 'Salad harvested'],
  );
  assert.deepEqual(copied, await photos(made.garden));
});

test('the final photos of a day come back, of the garden and of its bed', async () => {
  const photos = async (id) =>
    (
      await db.query(
        `select day::text, bed_id, split_part(photo_path, '/', 2) as photo from public.garden_day_photos
         where garden_id = $1 order by bed_id nulls first, photo_order`,
        [id],
      )
    ).rows;
  const original = await photos(made.garden);
  assert.deepEqual(
    original.map(({ day, bed_id: bedId }) => [day, bedId]),
    [
      ['2026-03-05', null],
      ['2026-03-05', null],
      ['2026-03-05', 'raised'],
    ],
  );
  const garden = await importWhole(file);
  assert.deepEqual(await photos(garden.id), original);
});

// A record whose outcome is of one area, with no areas in its crops: a shape the database refuses.
const ofOneArea = ({ plant_outcome: value, ...row }) => {
  if (!value) return { ...row, plant_outcome: value };
  const [{ areaId }] = value.groups[0].areas;
  const groups = value.groups.map(({ areas, ...group }) => ({ ...group, positions: areas[0].positions }));
  return { ...row, plant_outcome: { ...value, areaId, groups } };
};

test('the format a crop is planted in is in the file', async () => {
  assert.equal(file.formatVersion, 2);
  const planted = (data) => JSON.stringify(data).match(/"format":"F1"/g)?.length ?? 0;
  assert.ok(planted(file.records) > 0);
  const garden = await importWhole(file);
  const { garden_records: records } = await rowsOf(garden.id);
  assert.equal(planted(records.map((row) => row.scene)), planted(file.records.map((row) => row.scene)));
});

test('the materials spread are in the file, and an activity without its lists of them is refused', async () => {
  const spread = (rows) => rows.flatMap((row) => row.completed_amendments ?? []);
  assert.deepEqual(
    spread(file.activities).map(({ name, grams, areas }) => [name, grams, areas]),
    [['Manure', 7500, []]],
  );
  const garden = await importWhole(file);
  assert.deepEqual(spread((await rowsOf(garden.id)).garden_activities), spread(file.activities));
  await db.as(owner);
  const without = ({ amendments: _, completed_amendments: __, ...row }) => row;
  await rejectsWith(importWhole({ ...file, activities: file.activities.map(without) }), '23502');
});

test('the care an activity carries out and the care put aside are in the file', async () => {
  const cares = (rows) => rows.flatMap((row) => (row.care ? [[row.title, row.care]] : []));
  const aside = (rows) => rows.map((row) => [row.kind, row.rule_id, row.crop_id, row.bed_id, row.area_ids, row.day]);
  const tomato = file.careMarks[0].crop_id;
  assert.deepEqual(cares(file.activities), [
    ['Top dressing', { ruleId: careRuleId, cropIds: [tomato], areaIds: ['tomatoes'] }],
  ]);
  assert.deepEqual(aside(file.careMarks), [
    ['not_followed', careRuleId, tomato, null, null, null],
    ['skipped', careRuleId, tomato, 'raised', ['tomatoes'], '2026-03-20'],
  ]);
  // The editor put them aside: they are not the owner's.
  assert.deepEqual(
    file.careMarks.map((row) => row.mine),
    [false, false],
  );
  const copy = await rowsOf((await importWhole(file)).id);
  assert.deepEqual(cares(copy.garden_activities), cares(file.activities));
  assert.deepEqual(aside(copy.garden_care_marks), aside(file.careMarks));
  assert.deepEqual(
    copy.garden_care_marks.map((row) => row.actor_id),
    [null, null],
  );
});

test('plants picked, harvested or lost name their areas, and an outcome of one area is refused', async () => {
  const outcomes = (rows) => rows.flatMap((row) => (row.plant_outcome ? [row.plant_outcome.groups] : []));
  const now = outcomes(file.records);
  assert.deepEqual(now[0][0].areas, [{ areaId: 'salad', positions: ['0:0:0', '0:0:1'], count: 2 }]);
  const garden = await importWhole(file);
  assert.deepEqual(outcomes((await rowsOf(garden.id)).garden_records), now);
  await db.as(owner);
  await rejectsWith(importWhole({ ...file, records: file.records.map(ofOneArea) }), '23514');
});

test('plants at the end of their cycle are imported, and carry no weight; plants recorded as removed are not', async () => {
  const withOutcome = (kind, weightGrams) => {
    const copy = structuredClone(file);
    const { plant_outcome: loss } = copy.records.find((row) => row.plant_outcome?.kind === 'dead');
    loss.kind = kind;
    loss.groups[0].weightGrams = weightGrams;
    return copy;
  };
  const garden = await importWhole(withOutcome('finished', null));
  const kinds = (await rowsOf(garden.id)).garden_records.map((row) => row.plant_outcome?.kind);
  assert.ok(kinds.includes('finished'));
  await db.as(owner);
  await rejectsWith(importWhole(withOutcome('finished', 200)), '23514');
  // Taking plants out is work of a draft, and no outcome any more.
  await rejectsWith(importWhole(withOutcome('removed', null)), '23514');
});

test('an import sent again after a lost answer opens the garden it made', async () => {
  const garden = await importWhole(file);
  assert.equal(await stage(garden.id, made.photo), true, 'the photo is there already');
  const again = await importGarden(garden.id, file);
  assert.deepEqual(again, garden);
  assert.equal((await one('select count(*)::int as n from public.gardens')).n, 2);
});

test('an editor can export the garden and own a copy; another person cannot export it', async () => {
  await db.as(editor);
  const data = await exportGarden(made.garden);
  assert.equal(data.drafts.filter((draft) => draft.mine).length, 1);
  assert.equal((await importWhole(data)).owner_id, editor);
  await db.as(outsider);
  await rejectsWith(exportGarden(made.garden), '42501');
  await rejectsWith(exportGarden(null), '42501');
});

test('nobody writes into another person’s garden with an import', async () => {
  const before = await contents(made.garden);
  await db.as(outsider);
  await rejectsWith(importGarden(made.garden, withoutPhotos(file)), '42501');
  await rejectsWith(stage(made.garden, id()), '42501');
  // Under the original's own ids the copy is still another garden, and its photo is its own.
  const garden = await importWhole(file);
  assert.equal(garden.owner_id, outsider);
  await db.as(outsider);
  assert.equal((await db.query('select id from public.garden_records')).rows.length, file.records.length);
  assert.deepEqual(await contents(made.garden), before);
  // An editor's import into the id of a garden they only share is refused too.
  await db.as(editor);
  await rejectsWith(importGarden(made.garden, withoutPhotos(file)), '42501');
  await rejectsWith(importGarden(null, withoutPhotos(file)), '23502');
});

test('a photo is imported only from the person who sent it, for the garden it was sent for', async () => {
  const garden = id();
  await send(
    garden,
    photosOf(file).filter((photo) => photo !== made.photo),
  );
  await stage(garden, made.photo);
  await db.as(outsider);
  await rejectsWith(upload(`${garden}/${made.photo}`), '42501');
  await rejectsWith(stage(garden, made.photo), 'P4631');
  await rejectsWith(importGarden(garden, file), 'P4631');
  await db.as(owner);
  await rejectsWith(importGarden(garden, file), 'P4631');
  await rejectsWith(upload(`${garden}/${id()}`), '42501');
  await upload(`${garden}/${made.photo}`);
  await rejectsWith(importGarden(id(), file), 'P4631');
  assert.equal((await importGarden(garden, file)).id, garden);
});

// Each change to the file that must refuse it, and the code it is refused with.
const change = (section, find, values) => (data) => {
  const row = data[section].find(find);
  assert.ok(row, `the file has a row to change in ${section}`);
  Object.assign(row, typeof values === 'function' ? values(row) : values);
};

const any = () => true;
const titled = (title) => (row) => row.title === title;
const outcome = (row) => row.plant_outcome;
const planned = (row) => row.status === 'planned';
const ofActivity = (data) => (row) => data.activities.some((activity) => activity.completion_record_id === row.id);

// The photos of the first row that has some, taken away from it.
function takePhotos(rows) {
  const row = rows.find(({ photos }) => photos.length);
  const { photos } = row;
  row.photos = [];
  return photos;
}

const alter = (column, edit) => (row) => {
  const value = structuredClone(row[column]);
  edit(value);
  return { [column]: value };
};

const badFiles = {
  'another kind of file': [(data) => (data.format = 'myco-catalogue'), '22023'],
  'a newer format': [(data) => (data.formatVersion = 3), '22023'],
  'the format before, with the numbers of the areas inside the texts': [(data) => (data.formatVersion = 1), '22023'],
  'a format before the first': [(data) => (data.formatVersion = 0), '22023'],
  'a format written as text': [(data) => (data.formatVersion = '2'), '22023'],
  'a care that names no crop': [
    change('activities', titled('Water'), { care: { ruleId: careRuleId, areaIds: ['salad'] } }),
    '23514',
  ],
  'a care on work that is not care': [
    change('activities', titled('Lay the drip lines'), {
      care: { ruleId: careRuleId, cropIds: ['crop-tomato'], areaIds: ['salad'] },
    }),
    '23514',
  ],
  'no list of the care put aside': [(data) => delete data.careMarks, '22023'],
  'a care skipped without its areas': [
    change('careMarks', (row) => row.kind === 'skipped', { area_ids: null }),
    '23514',
  ],
  'a care put aside in the future': [change('careMarks', any, { created_at: '2999-01-01T00:00:00Z' }), 'P4522'],
  'materials that are not valid': [
    change(
      'activities',
      (row) => row.completed_amendments.length,
      alter('completed_amendments', (lines) => (lines[0].grams = -1)),
    ),
    '23514',
  ],
  'no list of the photos of days': [(data) => delete data.dayPhotos, '22023'],
  'a photo of a day to come': [(data) => (data.dayPhotos[0].day = '2999-01-01'), 'P4522'],
  'a missing list': [(data) => delete data.records, '22023'],
  'a list that is not one': [(data) => (data.notes = {}), '22023'],
  'a row that is not one': [(data) => (data.notes = [null]), '22023'],
  'no garden': [(data) => delete data.garden, '23514'],
  'a region this catalogue does not cover': [(data) => (data.garden.location.regionCode = 'IT-99'), '23514'],
  'a layout that is not valid': [
    change(
      'records',
      any,
      alter('scene', (scene) => (scene.beds[0].widthCm = 7)),
    ),
    '23514',
  ],
  'a draft that is not valid': [change('drafts', any, { document: {} }), '23514'],
  'a planner row that is not valid': [
    change(
      'draftActivities',
      any,
      alter('activities', (rows) => (rows[0].extra = 1)),
    ),
    '23514',
  ],
  'a row twice': [(data) => data.records.push(data.records[0]), '23505'],
  'an activity without its record': [
    (data) => (data.records = data.records.filter((record) => record.bed_id !== 'new')),
    '23503',
  ],
  'a record in the future': [change('records', any, { record_date: '2999-01-01' }), 'P4522'],
  'work done in the future': [change('activities', titled('Water'), { completed_date: '2999-01-01' }), 'P4522'],
  'a note in the future': [change('notes', any, { observed_on: '2999-01-01' }), 'P4522'],
  'a time in the future': [change('notes', any, { created_at: '2999-01-01T00:00:00Z' }), 'P4522'],
  'more seedlings used than sown': [
    change(
      'seedbedEvents',
      any,
      alter('changes', (changes) => (changes[0].sown = 1)),
    ),
    'P4501',
  ],
  'a change the plan does not show': [
    change(
      'activities',
      titled('Spread leaves · Area {#}'),
      alter('activity_changes', (changes) => (changes[0].after = [])),
    ),
    '23514',
  ],
  'a change of no known kind': [
    change(
      'activities',
      titled('Spread leaves · Area {#}'),
      alter('activity_changes', (changes) => (changes[0].facet = 'x')),
    ),
    '23514',
  ],
  'changes without a plan': [
    change('activities', titled('Spread leaves · Area {#}'), {
      planned_snapshot: null,
      source_draft_id: null,
      source_draft_version: null,
    }),
    '23514',
  ],
  'work of a draft without its plan': [
    change('activities', titled('Water'), { planned_snapshot: null, source_draft_version: null }),
    '23514',
  ],
  'planting without a plan or changes': [
    change('activities', titled('Lay the drip lines'), { activity_type: 'planting' }),
    '23514',
  ],
  'a transplant batch that is not valid': [
    change(
      'activities',
      (row) => row.activity_type === 'transplant' && row.status === 'planned',
      alter('activity_changes', (changes) => (changes[0].transplantBatch.positions = ['here'])),
    ),
    '23514',
  ],
  'seedbed lines that are not valid': [
    change(
      'activities',
      titled('Sow tomatoes'),
      alter('seedbed_lines', (lines) => (lines[0].planned = 1.5)),
    ),
    '23514',
  ],
  'a cut that is not valid': [
    change(
      'activities',
      titled('Cut the cover'),
      alter('green_manure_cut', (cut) => (cut.material = {})),
    ),
    '23514',
  ],
  'planted positions that are not valid': [
    change('activities', (row) => row.completed_transplant_positions, { completed_transplant_positions: ['x'] }),
    '23514',
  ],
  'a completion on work still planned': [
    change('activities', titled('Tie the tomatoes'), { completed_notes: 'Done' }),
    '23514',
  ],
  'seedbed quantities that are not whole': [
    change(
      'seedbedEvents',
      any,
      alter('changes', (changes) => (changes[0].sown = 15.5)),
    ),
    '23514',
  ],
  'a seedbed event of another kind of work': [
    change('seedbedEvents', (row) => row.kind === 'seedbed_loss', { kind: 'seedbed_discard' }),
    '23514',
  ],
  'an outcome with a wrong count': [
    change(
      'records',
      outcome,
      alter('plant_outcome', (value) => (value.groups[0].count = 99)),
    ),
    '23514',
  ],
  'an outcome with a wrong count in an area': [
    change(
      'records',
      outcome,
      alter('plant_outcome', (value) => (value.groups[0].areas[0].count = 99)),
    ),
    '23514',
  ],
  'an outcome with an area twice': [
    change(
      'records',
      outcome,
      alter('plant_outcome', ({ groups: [group] }) => {
        group.areas.push(group.areas[0]);
        group.count *= 2;
      }),
    ),
    '23514',
  ],
  'an outcome of a crop that is not one': [
    change(
      'records',
      outcome,
      alter('plant_outcome', (value) => (value.groups[0].crop = { id: 1 })),
    ),
    '23514',
  ],
  'an outcome of no known layout': [
    change(
      'records',
      outcome,
      alter('plant_outcome', (value) => (value.layoutId = 'x')),
    ),
    '22P02',
  ],
  'a photo that was not sent': [change('notes', any, { photo: id() }), 'P4631'],
  'a photo of work not yet done': [
    (data) => Object.assign(data.activities.find(planned), { photos: takePhotos(data.activities) }),
    '23514',
  ],
  'a photo of a record an activity stands for': [
    (data) => Object.assign(data.records.find(ofActivity(data)), { photos: takePhotos(data.records) }),
    '23514',
  ],
};

for (const [name, [edit, code]] of Object.entries(badFiles))
  test(`a file with ${name} is refused whole`, async () => {
    const garden = id();
    await send(garden, photosOf(file));
    edit(file);
    await rejectsWith(importGarden(garden, file), code);
    await db.as();
    assert.equal((await one('select count(*)::int as n from public.gardens')).n, 1);
    const { rows } = await db.query('select distinct state from public.photo_uploads where garden_id=$1', [garden]);
    assert.deepEqual(rows, [{ state: 'staged' }]);
  });
