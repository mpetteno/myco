import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

import { createDatabase, databaseCopies, rejectsWith } from '../../support/database.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

const admin = '11111111-1111-4111-8111-111111111111';
const reader = '22222222-2222-4222-8222-222222222222';
let db, categoryId, plantTypeId;

// The catalogue, an administrator, an unused category "Biochar" and a crop; each test gets its own copy.
const setup = databaseCopies(async () => {
  const db = await createDatabase({ users: { [admin]: 'admin@example.test', [reader]: 'reader@example.test' } });
  await seedCatalogue(db);
  await db.query('insert into public.catalogue_administrators(user_id) values ($1)', [admin]);
  await db.as(admin);
  const categoryId = (await db.query("insert into public.product_categories(name) values ('Biochar') returning id"))
    .rows[0].id;
  const familyId = (await db.query("insert into public.plant_families(name) values ('Nightshades') returning id"))
    .rows[0].id;
  const plantTypeId = (
    await db.query("insert into public.plant_types(family_id,name) values ($1,'Tomato') returning id", [familyId])
  ).rows[0].id;
  return { db, categoryId, plantTypeId };
});

beforeEach(async () => ({ db, categoryId, plantTypeId } = await setup()));
afterEach(() => db.close());

const categoryCount = async () =>
  (await db.query('select count(*)::int as count from public.product_categories where id=$1', [categoryId])).rows[0]
    .count;

test('a signed-in reader cannot add a product or a product category', async () => {
  await db.as(reader);
  await rejectsWith(db.query("insert into public.product_categories(name) values ('Unauthorised')"), '42501');
  await rejectsWith(
    db.query("insert into public.products(category_id,name) values ($1,'Unauthorised')", [categoryId]),
    '42501',
  );
});

test('an unused product category is removed', async () => {
  await db.as(admin);
  await db.query('select public.remove_product_category($1,1)', [categoryId]);
  assert.equal(await categoryCount(), 0);
});

test('a product category in use cannot be removed', async () => {
  await db.as(admin);
  await db.query("insert into public.products(category_id,name) values ($1,'Pine biochar')", [categoryId]);
  await rejectsWith(db.query('select public.remove_product_category($1,1)', [categoryId]), '23503');
  assert.equal(await categoryCount(), 1);
});

test('removing a product category with a stale version is refused and keeps it', async () => {
  await db.as(admin);
  await db.query("update public.product_categories set rate_amount=2, rate_unit='kg' where id=$1", [categoryId]);
  await rejectsWith(db.query('select public.remove_product_category($1,1)', [categoryId]), '40001');
  assert.equal(await categoryCount(), 1);
});

// The checks read "both empty, or both valid"; with one side empty Postgres accepts the row (Stage 4).
test(
  'a product category rate needs both an amount and a unit',
  { todo: 'red: half-filled rates are stored' },
  async () => {
    await db.as(admin);
    await rejectsWith(
      db.query("insert into public.product_categories(name,rate_amount) values ('Amount only',2)"),
      '23514',
    );
    await rejectsWith(
      db.query("insert into public.product_categories(name,rate_unit) values ('Unit only','kg')"),
      '23514',
    );
  },
);

test('a product rate needs both an amount and a unit', { todo: 'red: half-filled rates are stored' }, async () => {
  await db.as(admin);
  await rejectsWith(
    db.query("insert into public.products(category_id,name,rate_amount) values ($1,'Amount only',2)", [categoryId]),
    '23514',
  );
  await rejectsWith(
    db.query("insert into public.products(category_id,name,rate_unit) values ($1,'Unit only','kg')", [categoryId]),
    '23514',
  );
});

test(
  'a seedbed transplant range needs both its first and last day',
  { todo: 'red: a range with one end is stored' },
  async () => {
    await db.as(admin);
    await rejectsWith(
      db.query('insert into public.plant_guidance(plant_type_id,seedbed_transplant_min_days) values ($1,5)', [
        plantTypeId,
      ]),
      '23514',
    );
    await rejectsWith(
      db.query('insert into public.plant_guidance(plant_type_id,seedbed_transplant_max_days) values ($1,-3)', [
        plantTypeId,
      ]),
      '23514',
    );
  },
);
