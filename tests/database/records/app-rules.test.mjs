/*
 * The record limits the app works with are the limits the database enforces: at the
 * app's limit the database saves the record, one past it the database refuses it.
 */

import assert from 'node:assert/strict';
import { after, afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const app = await loadModule('tests/database/records/app-rules-modules.ts', 'records-app-rules');
const owner = crypto.randomUUID();
const area = patternArea('alternating', { occupiedPlantPositions: ['0:0:0', '1:1:0'] });
let db, garden, layout, today;

// A garden recorded today with two planted positions, and its owner; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [owner]: 'owner@example.test' } });
  await seedCatalogue(db);
  await db.as(owner);
  const row = async (sql, params) => (await db.query(sql, params)).rows[0];
  const { today } = await row("select to_char(now() at time zone 'UTC','YYYY-MM-DD') as today");
  const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
  const { id: garden } = await row(
    "insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,'Outcomes',200,300,$2) returning id",
    [owner, location],
  );
  const document = {
    name: 'Outcomes',
    dimensions: { widthCm: 200, lengthCm: 300 },
    beds: [{ ...bed, areaPlan: patternPlan(area) }],
  };
  const layout = await row(
    "select * from public.save_garden_record($1,$2,null,$3,$4,'UTC','Planted','',$5,'layout',null)",
    [garden, crypto.randomUUID(), crypto.randomUUID(), today, document],
  );
  return { db, garden, layout, today };
});

beforeEach(async () => {
  ({ db, garden, layout, today } = await setup());
  await db.as(owner);
});

afterEach(() => db.close());
after(cleanupModules);

const harvest = (weightGrams) =>
  db.query("select * from public.record_garden_plant_outcome($1,$2,$3,$4,$5,'UTC',$6,$7,'harvested','Harvest','')", [
    garden,
    layout.id,
    layout.version,
    crypto.randomUUID(),
    today,
    bed.id,
    JSON.stringify([{ cropKey: 'crop-a', areas: [{ areaId: area.id, positions: ['0:0:0'] }], weightGrams }]),
  ]);

test('the app and the database agree on the heaviest harvest of one crop', async () => {
  const limit = app.MAX_HARVEST_GRAMS;
  assert.ok(Number.isSafeInteger(limit) && limit > 0, 'MAX_HARVEST_GRAMS is exported as a whole number');
  await rejectsWith(harvest(limit + 1), '22023');
  const saved = (await harvest(limit)).rows[0];
  assert.equal(saved.plant_outcome.groups[0].weightGrams, limit);
});
