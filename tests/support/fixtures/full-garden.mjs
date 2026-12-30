/*
 * A garden with every kind of data a person can put in one, made only through the functions the
 * app calls: drafts of two people, planner rows, records that were corrected and deleted,
 * activities planned, completed and cancelled, the seedbed, a green manure and its cut, plant
 * outcomes, composters with their fill levels, and photos of a note, an activity, a harvest and a day. The
 * garden export's tests copy it. Dates are in the spring of 2026, except what the database dates today.
 */

import { activityCalls, editor, id, owner } from './activities.mjs';
import { clearedGround } from './areas.mjs';
import { patternArea, patternPlan } from './patterns.mjs';

const bucket = 'garden-note-images';

export const composterId = '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0041';

/** A care rule of the catalogue, which a care activity of the garden carries out and its people put aside. */
export const careRuleId = '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0051';

const straw = { id: 'straw-layer', material: { id: 'straw', name: 'Straw', version: 1, notes: '' } };
const leaves = { id: 'leaves-layer', material: { id: 'leaves', name: 'Leaves', version: 1, notes: '' } };

const area = (areaId, xCm, values) => ({
  ...patternArea('single'),
  id: areaId,
  xCm,
  widthCm: 100,
  lengthCm: 100,
  ...values,
});

const tomatoes = area('tomatoes', 0, { name: 'Tomatoes', mulch: [straw] });
const plainSalad = area('salad', 125);

// The salad is planted in a format, which the file carries with the crop.
const salad = {
  ...plainSalad,
  pattern: { ...plainSalad.pattern, crop: { ...plainSalad.pattern.crop, format: 'F1' } },
};

const crop = tomatoes.pattern.crop;

const cover = {
  ...clearedGround(area('cover', 0)),
  kind: 'broadcast',
  purpose: 'green_manure',
  density: 12,
  densityUnit: 'g_m2',
  sowing: {
    kind: 'mixture',
    mixture: { id: 'mix', name: 'Cover', notes: '', version: 1, components: [{ crop, percentage: 100 }] },
  },
};

delete cover.prepared;

const bed = (bedId, yCm, areas) => ({
  id: bedId,
  name: `Bed ${bedId}`,
  xCm: 0,
  yCm,
  widthCm: 250,
  lengthCm: 100,
  areaPlan: patternPlan(...areas),
});

const layout = (beds, extra) => ({ name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds, ...extra });
const start = layout([bed('raised', 0, [clearedGround(tomatoes), salad]), bed('low', 125, [clearedGround(cover)])]);

const aim = layout(
  [
    bed('raised', 0, [
      { ...tomatoes, succession: { turns: 2, intervalDays: 10 } },
      { ...salad, mulch: [leaves] },
    ]),
    bed('low', 125, [cover]),
    bed('new', 250, []),
    bed('mistake', 375, []),
  ],
  {
    seedbed: {
      links: [{ bedId: 'raised', areaId: 'tomatoes', cropKey: crop.id, transplantOnly: true }],
      manual: [{ crop, seeds: 4 }],
    },
  },
);

const checklist = [
  { id: 'water', text: 'Water first', done: true },
  { id: 'tie', text: 'Tie the stems', done: false },
];

/**
 * Builds the garden in `db`, which holds the accounts of activities.mjs and the starter
 * catalogue. Answers its id and the ids a test names. The session is left as the owner's.
 */
export async function fullGarden(db) {
  const { one, user, save, record, review } = activityCalls(() => db);
  await db.query(
    `with family as (insert into public.plant_families(name) values('Solanaceae') returning id)
     insert into public.care_rules(id,family_id,kind,name) select $1,id,'feeding','Top dressing' from family`,
    [careRuleId],
  );
  await user(owner);
  const { id: garden } = await one(
    `insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Kitchen garden',500,500,$2) returning id`,
    [owner, { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia', city: 'Pavia' }],
  );
  await db.query('select public.share_garden($1,$2)', [garden, 'editor@example.test']);
  await db.query("select public.save_garden_calendar_subscription($1,null,array['planned'],array['care'])", [garden]);

  await record(await save(garden, start), '2026-03-01');
  const photograph = () => storedPhoto({ db, one }, garden);
  const calls = workCalls({ db, one, review, photograph });
  const finished = await save(garden, start);
  const [weeding] = await calls.schedule(finished, [
    { activityType: 'care', plannedDate: '2026-03-01', title: 'Weed', bedId: 'low' },
  ]);
  await calls.complete(weeding, '2026-03-01');
  await one('select * from public.set_garden_draft_closed($1,$2,$3,true)', [garden, finished.id, finished.version]);
  const draft = await save(garden, aim);
  const work = await scheduledWork({ db, one, ...calls }, draft);
  const records = await correctedRecords({ one, save }, garden);
  await outcomes(one, garden, await photograph());
  await composters({ one, save, ...calls }, garden);
  const photo = await notes(db, one, garden, await photograph());
  for (const [bedId, paths] of [
    [null, [await photograph(), await photograph()]],
    ['raised', [await photograph()]],
  ])
    await one("select public.save_garden_day_photos($1,'2026-03-05',$2,'{}',$3)", [garden, bedId, paths]);
  await plannerRows({ one }, draft, work);

  // Another person's draft, and a draft the activities no longer have.
  await user(editor);
  await save(garden, layout([bed('raised', 0, [salad])]));
  // Care the editor puts aside: one not followed for the tomatoes, and an occurrence skipped.
  const aside = { ruleId: careRuleId, cropId: crop.id };
  const skipped = { ...aside, id: id(), kind: 'skipped', bedId: 'raised', areaIds: ['tomatoes'], day: '2026-03-20' };
  await one('select public.mark_garden_care($1,$2)', [
    garden,
    JSON.stringify([{ ...aside, id: id(), kind: 'not_followed' }, skipped]),
  ]);
  await user(owner);
  return { garden, draft, photo, ...work, ...records };
}

// A photo sent for the garden, not yet of anything: its path.
async function storedPhoto({ db, one }, garden) {
  const photo = id();
  await one('select public.stage_note_photo($1,$2)', [garden, photo]);
  await db.query('insert into storage.objects(bucket_id,name) values($1,$2)', [bucket, `${garden}/${photo}`]);
  return `${garden}/${photo}`;
}

function workCalls({ db, one, review, photograph }) {
  // An open draft follows the recorded garden, so its version is read each time.
  const schedule = async (saved, rows) => {
    const draft = await one('select * from public.garden_drafts where id=$1', [saved.id]);
    const info = await review(draft);
    const request = [draft.garden_id, draft.id, draft.version, info.baseId, info.baseVersion, id(), rows];
    const call = "select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)";
    return (await db.query(call, request)).rows;
  };
  const complete = async (activity, date, actual = null, notes = 'Done', photos = []) =>
    (
      await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC',$6,true,$7,$8) as result", [
        activity.garden_id,
        activity.id,
        activity.version,
        id(),
        date,
        notes,
        actual && JSON.stringify(actual),
        photos,
      ])
    ).result.activity;
  // Deletes the record the activity left: the activity stays completed and still shows its words.
  const undo = async ({ garden_id: garden, completion_record_id: recordId }) => {
    const { version } = await one('select version from public.garden_records where id=$1', [recordId]);
    await db.query('select public.delete_garden_record($1,$2,$3,$4)', [garden, recordId, version, id()]);
    return recordId;
  };
  return { schedule, complete, undo, photograph };
}

async function scheduledWork({ one, schedule, complete, undo, photograph }, draft) {
  const add = (work, done) =>
    one("select * from public.add_garden_activity($1,$2,'UTC',$3,$4)", [draft.garden_id, id(), work, done]);
  const scope = (bedId, areaId) => ({ bedId, areaId });
  const line = (planned, buffer, sources) => ({ crop, planned, buffer, sources });
  const source = (count) => ({ bedId: 'raised', bedName: 'Bed raised', areaId: 'tomatoes', areaNumber: 1, count });
  const batchId = id();
  const transplant = (plannedDate, positions, seedbedCount) => ({
    activityType: 'transplant',
    plannedDate,
    title: 'Transplant tomatoes',
    ...scope('raised', 'tomatoes'),
    seedbedLines: [line(6, 0, [source(6)])],
    transplantBatch: { cropKey: crop.id, positions, seedbedCount, sowingBatchId: batchId },
  });
  const counts = (actual, more) => [{ actual, lost: 0, discarded: 0, ...more }];

  const [sowing, mistaken, newBed, wrongBed, coverSowing, cut, care, cancelled, watered, mulch, again] = await schedule(
    draft,
    [
      {
        activityType: 'seedbed_sowing',
        plannedDate: '2026-03-02',
        title: 'Sow tomatoes',
        sowingBatchId: batchId,
        seedbedLines: [line(16, 10, [source(6)])],
      },
      transplant('2026-03-03', ['0:0:0'], 1),
      {
        activityType: 'layout',
        plannedDate: '2026-03-03',
        title: 'Build the new bed',
        bedId: 'new',
        amendments: [{ id: 'spread', kind: 'manure', name: 'Manure', grams: 7500, fullDose: 4000, areaIds: [] }],
      },
      { activityType: 'layout', plannedDate: '2026-03-03', title: 'Build the wrong bed', bedId: 'mistake' },
      {
        activityType: 'planting',
        plannedDate: '2026-03-04',
        title: 'Sow the cover',
        greenManureSowing: true,
        ...scope('low', 'cover'),
      },
      {
        activityType: 'mulch',
        plannedDate: '2026-03-08',
        title: 'Cut the cover',
        greenManureCut: { profile: 'spring', nextCropDate: '2026-03-20' },
        ...scope('low', 'cover'),
      },
      {
        activityType: 'care',
        plannedDate: '2027-03-09',
        title: 'Tie the tomatoes',
        notes: 'Softly',
        workRecap: 'One tie a plant',
        workItems: checklist,
        bedId: 'raised',
      },
      { activityType: 'other', plannedDate: '2026-03-09', title: 'Never mind' },
      { activityType: 'care', plannedDate: '2026-03-05', title: 'Water', bedId: 'raised' },
      {
        activityType: 'mulch',
        plannedDate: '2027-04-01',
        title: 'Spread leaves · Area {#}',
        ...scope('raised', 'salad'),
      },
      transplant('2026-03-06', ['0:0:1', '0:0:2'], 1),
    ],
  );
  await complete(sowing, '2026-03-02', counts(15));
  const undoneTransplant = await undo(
    await complete(mistaken, '2026-03-03', counts(1, { positions: ['0:0:0'] }), 'Planted by mistake'),
  );
  await complete(newBed, '2026-03-03');
  const undoneBed = await undo(await complete(wrongBed, '2026-03-03'));
  await complete(coverSowing, '2026-03-04');
  await complete(watered, '2026-03-05', null, 'After the wind', [await photograph(), await photograph()]);
  await complete(again, '2026-03-06', counts(2, { positions: ['0:0:1', '0:0:2'], seedbedCount: 1, lost: 1 }));
  await complete(cut, '2026-03-08');
  // Work no draft holds, done and planned.
  const fed = { ruleId: careRuleId, cropIds: [crop.id], areaIds: ['tomatoes'] };
  await add(
    { activityType: 'care', plannedDate: '2026-03-07', title: 'Top dressing', bedId: 'raised', care: fed },
    true,
  );
  await add({ activityType: 'other', plannedDate: '2026-03-02', title: 'Lay the drip lines', bedId: 'raised' }, true);
  await add({ activityType: 'care', plannedDate: '2027-03-20', title: 'Put up the nets', workItems: checklist }, false);
  await one('select * from public.revise_garden_activity($1,$2,$3,$4,$5,$6,$7,$8,$9,true)', [
    cancelled.garden_id,
    cancelled.id,
    cancelled.version,
    id(),
    cancelled.planned_date,
    cancelled.title,
    'Not this year',
    '',
    '[]',
  ]);
  await schedule(draft, [transplant('2027-04-02', ['1:0:0'], 1)]);
  for (const [kind, count] of [
    ['seedbed_loss', 2],
    ['seedbed_discard', 1],
  ])
    await one("select * from public.record_garden_seedbed_adjustment($1,$2,$3,'2026-03-07','UTC',$4,$5,$6,$7)", [
      draft.garden_id,
      id(),
      kind,
      crop.id,
      count,
      'Seedlings gone',
      'Slugs',
    ]);
  return { sowing, coverSowing, cut, care, mulch, undoneTransplant, undoneBed };
}

async function correctedRecords({ one, save }, garden) {
  const latest = () =>
    one(
      `select * from public.garden_records where garden_id=$1 and deleted_at is null
       order by record_date desc, record_order desc limit 1`,
      [garden],
    );
  const write = (recordId, version, date, title, scene) =>
    one("select * from public.save_garden_record($1,$2,$3,$4,$5,'UTC',$6,$7,$8,'layout',null)", [
      garden,
      recordId,
      version,
      id(),
      date,
      title,
      'As measured',
      scene,
    ]);
  const { scene } = await latest();
  const corrected = await write(id(), null, '2026-03-10', 'Measured', scene);
  await write(corrected.id, 1, '2026-03-11', 'Measured again', scene);
  const deleted = await write(id(), null, '2026-03-11', 'Twice by mistake', scene);
  await one('select public.delete_garden_record($1,$2,1,$3)', [garden, deleted.id, id()]);
  // One bed of a draft, recorded on its own.
  const oneBed = await save(garden, { ...scene, beds: scene.beds.map((b) => ({ ...b, name: `${b.name} 2` })) });
  await one("select * from public.record_garden_draft($1,$2,$3,$4,$5,'2026-03-11','Renamed','',$6,'UTC')", [
    garden,
    oneBed.id,
    oneBed.version,
    id(),
    id(),
    'new',
  ]);
  await one('select public.delete_garden_draft($1,$2,$3)', [garden, oneBed.id, oneBed.version]);
  return { corrected: corrected.id, deletedRecord: deleted.id };
}

const latestRecord = (one, garden) =>
  one(
    `select id, version, scene from public.garden_records where garden_id=$1 and deleted_at is null
     order by record_date desc, record_order desc limit 1`,
    [garden],
  );

async function outcomes(one, garden, harvestPhoto) {
  for (const [kind, positions, weightGrams, day] of [
    ['picked', ['0:0:0', '0:0:1'], 250, '2026-04-01'],
    ['harvested', ['0:0:0'], 400, '2026-04-02'],
    ['dead', ['0:0:1'], null, '2026-04-03'],
  ]) {
    const seen = await latestRecord(one, garden);
    await one("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC','raised',$6,$7,$8,'',$9)", [
      garden,
      seen.id,
      seen.version,
      id(),
      day,
      JSON.stringify([{ cropKey: crop.id, areas: [{ areaId: 'salad', positions }], weightGrams }]),
      kind,
      `Salad ${kind}`,
      kind === 'harvested' ? [harvestPhoto] : [],
    ]);
  }
}

// A composter added by completed work, and a move still planned.
async function composters({ one, save, schedule, complete }, garden) {
  const bin = { id: composterId, name: 'Big bin', shape: 'cube', sideCm: 50, xCm: 400, yCm: 0 };
  const plan = async (value, plannedDate, title) => {
    const { scene } = await latestRecord(one, garden);
    const draft = await save(garden, { ...scene, composters: [value] });
    const [activity] = await schedule(draft, [{ activityType: 'composter', plannedDate, title, composterId }]);
    return activity;
  };
  await complete(await plan(bin, '2026-04-04', 'Add Big bin'), '2026-04-04');
  await plan({ ...bin, yCm: 100 }, '2027-04-03', 'Move Big bin');
  let reading = null;
  for (const percent of [20, 60]) {
    const seen = await latestRecord(one, garden);
    ({ id: reading } = await one(
      `select * from public.record_garden_composter_reading($1,$2,$3,$4,$5,$6,$7,(now() at time zone 'UTC')::date,'UTC')`,
      [garden, composterId, seen.id, seen.version, reading, id(), percent],
    ));
  }
}

// Answers the id of the photo of the first note.
async function notes(db, one, garden, path) {
  const write = (kind, { target = null, bedId = null, label = null, body = `About the ${kind}`, image = null } = {}) =>
    one("select * from public.save_garden_note($1,$2,null,$3,$4,$5,$6,$7,'2026-05-01','UTC',$8,'growth',$9)", [
      garden,
      id(),
      id(),
      kind,
      target,
      bedId,
      label,
      body,
      image,
    ]);
  await write('garden', { image: path });
  await write('bed', { target: 'raised', label: 'Bed raised' });
  await write('area', { target: 'tomatoes', bedId: 'raised', label: 'Tomatoes' });
  await write('composter', { target: composterId, label: 'Big bin' });
  await write('seedbed');
  await write('seedbed_crop', { target: crop.id, label: crop.name });
  const gone = await write('garden', { body: 'Wrong garden' });
  await one('select public.delete_garden_note($1,$2,$3)', [garden, gone.id, gone.version]);
  await db.as(editor);
  await write('garden', { body: 'From a friend' });
  await db.as(owner);
  return path.split('/')[1];
}

// Rows still to schedule: one of them a cut of a sowing already done, one named as an activity is.
async function plannerRows({ one }, saved, { coverSowing, care }) {
  const draft = await one('select * from public.garden_drafts where id=$1', [saved.id]);
  const row = (rowId, values) => ({
    id: rowId,
    activityType: 'care',
    bedId: 'raised',
    plannedDate: '',
    title: '',
    notes: '',
    ...values,
  });
  await one('select * from public.save_garden_draft_activities($1,$2,$3,null,$4,$5)', [
    draft.garden_id,
    draft.id,
    draft.version,
    id(),
    JSON.stringify([
      row('manure', { activityType: 'planting', greenManureDraft: { profile: 'autumn', cutDate: '' } }),
      row('cut-later', { activityType: 'mulch', greenManureCut: { profile: 'spring', sowingId: 'manure' } }),
      row('cut-done', { activityType: 'mulch', greenManureCut: { profile: 'spring', sowingId: coverSowing.id } }),
      row(care.id, { title: 'Tie the tomatoes', workItems: checklist }),
    ]),
  ]);
}
