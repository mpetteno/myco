/*
 * Where a composter's name goes on the garden drawing. See docs/planting.md, "Names on the
 * drawing".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { boxesOverlap, COMPOSTER_NAME_HEIGHT_PX, composterNamePlaces, screenBox } = await loadModule(
  'tests/unit/composters/name-places-modules.ts',
  'composter-name-places',
);

after(cleanupModules);

const flat = { pixelsPerCm: 1, rotationDeg: 0 };
const turned = { pixelsPerCm: 1, rotationDeg: 90 };

const bin = (id, xCm, yCm) => ({ id, xCm, yCm, widthCm: 100, lengthCm: 100 });

// The names of `composters`, each `widthPx` wide, in a garden where `others` stand too.
const place = (composters, { view = flat, widthPx = 60, others = [] } = {}) =>
  composterNamePlaces(
    composters.map((composter) => ({ composter, widthPx })),
    view,
    [...composters, ...others],
  );

test('a composter is named just under it, in the middle, as seen on the screen', () => {
  assert.deepEqual(place([bin('a', 200, 300)]).get('a'), {
    leftPx: 220,
    topPx: 406,
    widthPx: 60,
    heightPx: COMPOSTER_NAME_HEIGHT_PX,
  });
  // Turned a quarter, the plan's x runs down the screen and its y to the left.
  assert.deepEqual(place([bin('a', 200, 300)], { view: turned }).get('a'), {
    leftPx: -380,
    topPx: 306,
    widthPx: 60,
    heightPx: COMPOSTER_NAME_HEIGHT_PX,
  });
});

test('the names of two composters side by side keep clear of each other: the second goes above', () => {
  for (const view of [flat, turned]) {
    const places = place([bin('a', 200, 300), bin('b', 300, 300)], { view, widthPx: 160 });
    assert.equal(boxesOverlap(places.get('a'), places.get('b')), false);
  }
  const places = place([bin('a', 200, 300), bin('b', 300, 300)], { widthPx: 160 });
  assert.equal(places.get('a').topPx, 406);
  assert.deepEqual(places.get('b'), {
    leftPx: 270,
    topPx: 300 - 6 - COMPOSTER_NAME_HEIGHT_PX,
    widthPx: 160,
    heightPx: 18,
  });
});

test('a name keeps clear of the beds and the other composters: above, then to the right, then to the left', () => {
  const under = { id: 'bed', xCm: 150, yCm: 410, widthCm: 200, lengthCm: 100 };
  const over = bin('over', 200, 190);
  const right = bin('right', 310, 300);
  const above = place([bin('a', 200, 300)], { others: [under] }).get('a');
  assert.deepEqual([above.leftPx, above.topPx], [220, 300 - 6 - COMPOSTER_NAME_HEIGHT_PX]);
  const beside = place([bin('a', 200, 300)], { others: [under, over] }).get('a');
  assert.deepEqual([beside.leftPx, beside.topPx], [306, 350 - COMPOSTER_NAME_HEIGHT_PX / 2]);
  const before = place([bin('a', 200, 300)], { others: [under, over, right] }).get('a');
  assert.deepEqual([before.leftPx, before.topPx], [200 - 6 - 60, 350 - COMPOSTER_NAME_HEIGHT_PX / 2]);
  for (const other of [under, over, right]) assert.equal(boxesOverlap(before, screenBox(other, flat)), false);
});

test('a name with no room around its composter is cut to the composter’s width', () => {
  // Two long names one under the other: the second has only the width of its own composter left.
  const places = place([bin('a', 200, 300), bin('b', 200, 430)], {
    widthPx: 400,
    others: [bin('left', 80, 430), bin('right', 320, 430), bin('under', 320, 540)],
  });
  assert.deepEqual(places.get('b'), { leftPx: 200, topPx: 536, widthPx: 100, heightPx: COMPOSTER_NAME_HEIGHT_PX });
  assert.equal(boxesOverlap(places.get('a'), places.get('b')), false);
});

test('a name is left out when even the width of its composter has no room', () => {
  const crowded = place([bin('a', 200, 300)], {
    widthPx: 400,
    others: [bin('over', 200, 190), bin('under', 200, 410), bin('left', 90, 300), bin('right', 310, 300)],
  });
  assert.equal(crowded.has('a'), false);
});
