/*
 * The garden location the app accepts is the location the database accepts. For each text
 * of a location, the test finds the longest text the app accepts; the database must save
 * that and refuse one character more.
 */

import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const app = await loadModule('tests/database/gardens/app-rules-modules.ts', 'gardens-app-rules');
const owner = crypto.randomUUID();
let db;

// The catalogue and one account; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [owner]: 'owner@example.test' } });
  await seedCatalogue(db);
  return { db };
});

beforeEach(async () => {
  ({ db } = await setup());
  await db.as(owner);
});

afterEach(() => db.close());
after(cleanupModules);

const lombardy = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };

const createGarden = (location) =>
  db.query("insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Garden',500,500,$2)", [
    owner,
    location,
  ]);

// The longest text the app accepts, found by doubling and then halving the gap.
function appLimit(accepts) {
  let low = 1;
  let high = 2;
  while (accepts(high)) [low, high] = [high, high * 2];
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (accepts(middle)) low = middle;
    else high = middle;
  }
  return low;
}

for (const [what, field] of [
  ['the shown name of a place', 'displayName'],
  ['the city', 'city'],
  ['what a person typed to find the place', 'enteredLocation'],
])
  test(`the app and the database agree on the length of ${what}`, async () => {
    const located = (length) => ({ ...lombardy, [field]: 'x'.repeat(length) });
    assert.ok(app.validGardenLocation(located(1)), 'the app accepts one character');
    const limit = appLimit((length) => app.validGardenLocation(located(length)));
    await createGarden(located(limit));
    await rejectsWith(createGarden(located(limit + 1)), '23514');
  });
