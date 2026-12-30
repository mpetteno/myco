/*
 * The work a row of care becomes: one care activity for each bed with an area ticked, with the
 * rule, the row's crops there and the areas, and for a top dressing the material with the amount
 * of each bed. See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { careActivities, careAgainOn, careAmount, careGroundCm2, careThenOn, doseOnGround, roundedGrams } =
  await loadModule('tests/support/modules/care.ts', 'care-work');

after(cleanupModules);

const area = (id, number) => ({ id, name: '', number });

const row = {
  ruleId: 'feed',
  beds: [
    {
      id: 'bed-a',
      name: 'Kitchen bed',
      areas: [area('a', 1), area('b', 2)],
      cropIds: ['type-a', 'type-b'],
      activityIds: [],
    },
    { id: 'bed-b', name: 'Second bed', areas: [area('c', 1)], cropIds: ['type-a'], activityIds: [] },
  ],
};

const choice = (values = {}) => ({
  gardenId: 'garden',
  date: '2026-06-10',
  title: 'Feed the plants',
  recap: 'Spread around each plant and hoe in.',
  notes: 'Half the bed was dry.',
  beds: [
    { bedId: 'bed-a', areaIds: ['b', 'a'] },
    { bedId: 'bed-b', areaIds: ['c'] },
  ],
  ...values,
});

const product = {
  kind: 'fertilizer',
  name: 'Tomato feed',
  category: { id: 'fertilizers', name: 'Fertilizers', version: 1 },
  product: { id: 'tomato-feed', name: 'Tomato feed', category_id: 'fertilizers' },
  fullDose: 80,
};

test('a row of care becomes one care activity for each bed, with its rule, crops and areas', () => {
  assert.deepEqual(careActivities(row, choice()), [
    {
      gardenId: 'garden',
      bedId: 'bed-a',
      activityType: 'care',
      plannedDate: '2026-06-10',
      title: 'Feed the plants',
      notes: 'Half the bed was dry.',
      workRecap: 'Spread around each plant and hoe in.',
      workItems: [],
      // The areas in the order of the bed, whatever the order they were ticked in.
      care: { ruleId: 'feed', cropIds: ['type-a', 'type-b'], areaIds: ['a', 'b'] },
    },
    {
      gardenId: 'garden',
      bedId: 'bed-b',
      activityType: 'care',
      plannedDate: '2026-06-10',
      title: 'Feed the plants',
      notes: 'Half the bed was dry.',
      workRecap: 'Spread around each plant and hoe in.',
      workItems: [],
      care: { ruleId: 'feed', cropIds: ['type-a'], areaIds: ['c'] },
    },
  ]);
});

test('a bed with no area ticked is left out, and areas the row does not have are not taken', () => {
  const beds = [
    { bedId: 'bed-a', areaIds: ['a', 'elsewhere'] },
    { bedId: 'bed-b', areaIds: [] },
    { bedId: 'bed-c', areaIds: ['z'] },
  ];
  assert.deepEqual(
    careActivities(row, choice({ beds })).map(({ bedId, care }) => [bedId, care.areaIds]),
    [['bed-a', ['a']]],
  );
  assert.deepEqual(careActivities(row, choice({ beds: [] })), []);
});

test('a material is one line for each bed, with the amount of that bed on the areas ticked', () => {
  const beds = [
    { bedId: 'bed-a', areaIds: ['a', 'b'], grams: 160 },
    { bedId: 'bed-b', areaIds: ['c'], grams: 80 },
  ];
  const [first, second] = careActivities(row, choice({ beds, material: product }));
  assert.deepEqual(first.amendments, [
    {
      id: 'a:fertilizer:product',
      kind: 'fertilizer',
      name: 'Tomato feed',
      categoryId: 'fertilizers',
      productId: 'tomato-feed',
      grams: 160,
      fullDose: 80,
      areaIds: ['a', 'b'],
    },
  ]);
  assert.deepEqual(
    second.amendments.map(({ id, grams, areaIds }) => [id, grams, areaIds]),
    [['c:fertilizer:product', 80, ['c']]],
  );
  // A category alone names no product; a bed without an amount spreads nothing.
  const category = { ...product, product: undefined, name: 'Fertilizers' };
  const [line] = careActivities(row, choice({ beds, material: category }))[0].amendments;
  assert.deepEqual([line.id, line.productId, line.name], ['a:fertilizer:category', undefined, 'Fertilizers']);
  const without = [{ bedId: 'bed-a', areaIds: ['a'] }];
  assert.equal('amendments' in careActivities(row, choice({ beds: without, material: product }))[0], false);
});

test('the same care is planned again for another day, with its materials and without the notes', () => {
  const beds = [{ bedId: 'bed-b', areaIds: ['c'], grams: 80 }];
  const [activity] = careActivities(row, choice({ beds, material: product }));
  const again = careAgainOn(activity, '2026-06-24');
  assert.deepEqual(again, { ...activity, plannedDate: '2026-06-24', notes: '' });
});

test('the amount is what a product’s own dose comes to on the ground of the areas ticked', () => {
  const beds = [
    {
      ...bed,
      areaPlan: areaPlan(
        rows({ id: 'a', widthCm: 100, lengthCm: 120 }),
        rows({ id: 'b', yCm: 120, widthCm: 50, lengthCm: 80 }),
      ),
    },
  ];
  assert.equal(careGroundCm2(beds, 'bed-a', ['a']), 12_000);
  assert.equal(careGroundCm2(beds, 'bed-a', ['a', 'b', 'elsewhere']), 16_000);
  assert.equal(careGroundCm2(beds, 'bed-a', []), 0);
  assert.equal(careGroundCm2(beds, 'no-bed', ['a']), 0);

  // 80 g a square metre on 1.6 square metres.
  assert.equal(careAmount(product, 16_000), 130);
  // A category has only the usual dose of a base dressing, and a product may state none.
  assert.equal(careAmount({ ...product, product: undefined }, 16_000), undefined);
  assert.equal(careAmount({ ...product, fullDose: undefined }, 16_000), undefined);
  assert.equal(careAmount(undefined, 16_000), undefined);
});

test('an amount is rounded by its size, and too little is nothing', () => {
  assert.equal(roundedGrams(4), 0);
  assert.equal(roundedGrams(14), 10);
  assert.equal(roundedGrams(128), 130);
  assert.equal(roundedGrams(1249), 1200);
  assert.equal(roundedGrams(12_300), 12_500);
});

test('a dose by the square metre is what it comes to on its ground, rounded', () => {
  assert.equal(doseOnGround(250, 20_000), 500);
  assert.equal(doseOnGround(4000, 30_000), 12_000);
});

test('the activity of the second step of a care says which step it is', () => {
  const [second] = careActivities({ ...row, step: 2 }, choice());
  assert.deepEqual(second.care, { ruleId: 'feed', cropIds: ['type-a', 'type-b'], areaIds: ['a', 'b'], step: 2 });
});

test('a second step planned with the first takes its own name and day', () => {
  const [first] = careActivities(
    row,
    choice({ material: product, beds: [{ bedId: 'bed-a', areaIds: ['a'], grams: 90 }] }),
  );
  const then = careThenOn(first, '2026-08-31', 'Take the net down');
  assert.deepEqual(
    [then.care.step, then.plannedDate, then.title, then.notes, then.workRecap, then.amendments],
    [2, '2026-08-31', 'Take the net down', '', first.workRecap, undefined],
  );
  assert.equal(first.care.step, undefined);
});
