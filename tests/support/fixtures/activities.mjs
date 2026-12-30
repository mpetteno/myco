/*
 * The garden, the users and the database calls that the activities and records
 * database tests share. Each test file opens its own database in before(), so
 * activityCalls takes a function that returns it rather than the database.
 */

export const owner = '11111111-1111-4111-8111-111111111111';
export const editor = '22222222-2222-4222-8222-222222222222';
export const outsider = '33333333-3333-4333-8333-333333333333';
export const id = () => crypto.randomUUID();
export const baselineDate = '2026-03-01';
export const plantingDate = '2026-03-03';
export const mulchDate = '2026-03-05';
export const today = '2026-03-10';
export const bed = { id: 'raised', name: 'Raised bed', xCm: 0, yCm: 0, widthCm: 250, lengthCm: 150 };
export const base = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [bed] };

/** The accounts createDatabase makes, by user id. */
export const users = {
  [owner]: 'owner@example.test',
  [editor]: 'editor@example.test',
  [outsider]: 'outsider@example.test',
};

export function activityCalls(db) {
  const one = async (sql, args) => (await db().query(sql, args)).rows[0];
  const user = (userId) => db().as(userId);
  const asService = () => db().as(null, 'service_role');

  const save = (garden, document, draftId = id(), version = null) =>
    one('select * from public.save_garden_draft($1,$2,$3,$4,$5,$6)', [
      garden,
      draftId,
      version,
      id(),
      'Plan',
      document,
    ]);

  const record = (draft, date) =>
    one("select * from public.record_garden_draft($1,$2,$3,$4,$5,$6,$7,$8,$9,'UTC')", [
      draft.garden_id,
      draft.id,
      draft.version,
      id(),
      id(),
      date,
      'Recorded',
      '',
      null,
    ]);

  async function createGarden(document = base) {
    const { id: garden } = await one(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    );
    await record(await save(garden, document), baselineDate);
    return garden;
  }

  const latestRecord = (garden) =>
    one(
      `select * from public.garden_records where garden_id=$1 and deleted_at is null
       order by record_date desc, record_order desc limit 1`,
      [garden],
    );

  // Records the garden today with these composters, through a draft of its latest state.
  async function recordComposters(garden, composters) {
    const { scene } = await latestRecord(garden);
    const { day } = await one("select (now() at time zone 'UTC')::date::text as day");
    return record(await save(garden, { ...scene, composters }), day);
  }

  // The draft as it is now: an open draft follows the recorded garden, with a new version.
  const current = (draft) => one('select * from public.garden_drafts where id=$1', [draft.id]);

  const review = async (draft) =>
    (
      await one('select public.review_garden_draft($1,$2,$3,$4) as info', [
        draft.garden_id,
        draft.id,
        draft.version,
        'UTC',
      ])
    ).info;

  return { one, user, asService, save, record, createGarden, latestRecord, recordComposters, review, current };
}
