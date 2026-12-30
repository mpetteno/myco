/*
 * The note limits the app works with are the limits the database enforces: at the app's
 * limit the database saves the note, one past it the database refuses it.
 */

import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const app = await loadModule('tests/database/notes/app-rules-modules.ts', 'notes-app-rules');
const owner = crypto.randomUUID();
let db, garden;

// A garden with one recorded bed, and its owner; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [owner]: 'owner@example.test' } });
  await seedCatalogue(db);
  const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
  const garden = (
    await db.query(
      "insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Notebook',500,500,$2) returning id",
      [owner, location],
    )
  ).rows[0].id;
  const bed = { id: 'bed-a', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };
  const areaPlan = { version: 6, respectAreaSpacing: false, areas: [] };
  const scene = { name: 'Notebook', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [{ ...bed, areaPlan }] };
  await db.query(
    "insert into public.garden_records(id,garden_id,record_date,title,scene) values(gen_random_uuid(),$1,'2026-06-01','Recorded layout',$2)",
    [garden, scene],
  );
  return { db, garden };
});

beforeEach(async () => {
  ({ db, garden } = await setup());
  await db.as(owner);
});

afterEach(() => db.close());
after(cleanupModules);

const save = ({ kind = 'garden', target = null, label = null, body = 'Checked plants' }) =>
  db.query('select * from public.save_garden_note($1,$2,null,$3,$4,$5,null,$6,$7,$8,$9,null,null)', [
    garden,
    crypto.randomUUID(),
    crypto.randomUUID(),
    kind,
    target,
    label,
    '2026-06-05',
    'Europe/Rome',
    body,
  ]);

for (const [what, constant, note, code] of [
  ['the text of a note', 'MAX_NOTE_BODY_LENGTH', (n) => ({ body: 'x'.repeat(n) }), '23514'],
  [
    'the name a note keeps of what it is about',
    'MAX_NOTE_TARGET_LABEL_LENGTH',
    (n) => ({ kind: 'bed', target: 'bed-a', label: 'x'.repeat(n) }),
    '23514',
  ],
])
  test(`the app and the database agree on ${what}`, async () => {
    const limit = app[constant];
    assert.ok(Number.isSafeInteger(limit) && limit > 0, `${constant} is exported as a whole number`);
    await save(note(limit));
    await rejectsWith(save(note(limit + 1)), code);
  });
