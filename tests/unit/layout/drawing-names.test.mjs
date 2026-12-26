/*
 * The names on the drawings: what an area is called, how its name is fitted to the room it has,
 * and where a bed's own name goes. See docs/planting.md, "Names on the drawing".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { broadcast, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { component, patternArea } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const {
  areaPlantNames,
  bedNamePlaces,
  BED_NAME_HEIGHT_PX,
  boxesOverlap,
  catalogueText,
  emptyTranslations,
  fittedAreaName,
  planPoint,
  screenBox,
} = await loadModule('tests/unit/layout/drawing-names-modules.ts', 'drawing-names');

after(cleanupModules);

const display = catalogueText(emptyTranslations, 'en');
const names = (area) => areaPlantNames(area, display);

test('an area is named after its crop, with the cultivar apart', () => {
  const tomato = { ...snapshot, name: 'Tomato' };
  assert.deepEqual(names(rows({ crop: tomato })), { crops: ['Tomato'], cultivars: '' });
  const marzano = { ...tomato, cultivarId: 'm', cultivarName: 'San Marzano', cultivarVersion: 1 };
  assert.deepEqual(names(rows({ crop: marzano })), { crops: ['Tomato'], cultivars: 'San Marzano' });
  assert.deepEqual(names(broadcast({ sowing: { kind: 'crop', crop: marzano } })), {
    crops: ['Tomato'],
    cultivars: 'San Marzano',
  });
  assert.deepEqual(names(broadcast()), { crops: ['Green manure mix'], cultivars: '' });
  // The format planted goes with the cultivar, or stands alone for a crop planted without one.
  assert.deepEqual(names(rows({ crop: { ...marzano, format: 'F1' } })), {
    crops: ['Tomato'],
    cultivars: 'San Marzano · F1',
  });
  assert.deepEqual(names(rows({ crop: { ...tomato, format: 'F1' } })), { crops: ['Tomato'], cultivars: 'F1' });
});

test('a mixed area names each crop once, and the cultivars only when they are of one crop', () => {
  const [first, second] = [component('a'), component('b')];
  const mixed = (components) =>
    names(patternArea('alternating', { pattern: { ...patternArea('alternating').pattern, components } }));
  assert.deepEqual(mixed([first, second]), { crops: ['Crop a', 'Crop b'], cultivars: '' });
  const cultivar = (id, name) => ({ ...first, id, crop: { ...first.crop, cultivarId: id, cultivarName: name } });
  assert.deepEqual(mixed([cultivar('x', 'Red'), cultivar('y', 'Blue')]), {
    crops: ['Crop a'],
    cultivars: 'Red + Blue',
  });
  assert.deepEqual(mixed([cultivar('x', 'Red'), second]), { crops: ['Crop a', 'Crop b'], cultivars: '' });
});

test('ground with nothing in it, and a crop not chosen yet, have no name', () => {
  assert.deepEqual(names(unplanted({ name: 'Corner' })).crops, []);
  assert.deepEqual(names(rows({ occupiedPlantPositions: [] })).crops, []);
  assert.deepEqual(names(rows({ crop: { ...snapshot, id: '' } })).crops, []);
});

// Every letter as wide as half its size, so a width is easy to work out.
const measure = (text, fontSizePx) => (text.length * fontSizePx) / 2;

const fit = (crops, [widthPx, heightPx], { cultivars = '', number } = {}) => {
  const label = fittedAreaName({ crops, cultivars }, { widthPx, heightPx }, measure, number);
  if (!label) return null;
  // As it stands on the screen, a label never leaves the room it was given.
  const [across, down] = label.upright ? [label.heightPx, label.widthPx] : [label.widthPx, label.heightPx];
  assert.ok(across <= widthPx && down <= heightPx, `${label.lines[0].text} stays inside`);
  return `${label.upright ? 'up: ' : ''}${label.lines.map((line) => line.text).join(' / ')}`;
};

test('a name is whole where there is room, on one line, on two or upright', () => {
  assert.equal(fit(['Winter onion'], [200, 80], { cultivars: 'Red' }), 'Winter onion / Red');
  assert.equal(fit(['Winter onion'], [200, 20], { cultivars: 'Red' }), 'Winter onion');
  assert.equal(fit(['Winter onion'], [60, 80]), 'Winter / onion');
  assert.equal(fit(['Winter onion'], [20, 90]), 'up: Winter onion');
  assert.equal(fit(['Carrot', 'Winter onion'], [300, 20]), 'Carrot + Winter onion');
  assert.equal(fit(['Carrot', 'Winter onion', 'Bean'], [70, 20]), 'Carrot +2');
});

test('a smaller size is tried before a name is cut', () => {
  const label = fittedAreaName({ crops: ['Tomatoes'], cultivars: '' }, { widthPx: 48, heightPx: 20 }, measure);
  assert.deepEqual(label.lines, [{ text: 'Tomatoes', fontSizePx: 10 }]);
});

test('a name too long is cut in each word, so two onions side by side stay apart', () => {
  const room = [34, 32];
  assert.equal(fit(['Winteronion late'], room), 'Wint… / late');
  assert.equal(fit(['Winteronion early'], room), 'Wint… / early');
  assert.equal(fit(['Winteronion', 'Bean'], [46, 14]), 'Wint… +1');
});

test('with no room for a name an area shows its number, where the screen numbers areas', () => {
  assert.equal(fit(['Winter onion'], [14, 12], { number: '7' }), '7');
  assert.equal(fit(['Winter onion'], [14, 12]), null);
  assert.equal(fit(['Winter onion'], [5, 5], { number: '7' }), null);
  assert.equal(fit([], [200, 80], { number: '7' }), null);
});

const flat = { pixelsPerCm: 1, rotationDeg: 0 };
const turned = { pixelsPerCm: 1, rotationDeg: 90 };
const garden = { widthCm: 1000, lengthCm: 600 };

const wide = { id: 'wide', xCm: 100, yCm: 100, widthCm: 400, lengthCm: 100 };

const place = (beds, { view = flat, others = [], widthPx = 60 } = {}) =>
  bedNamePlaces(
    beds.map((bed) => ({ bed, widthPx, leastWidthPx: 40 })),
    [...beds, ...others],
    garden,
    view,
  );

test('a point of the screen and of the plan are the same point in either turn', () => {
  for (const view of [flat, turned]) {
    const box = screenBox(wide, view);
    const corner = planPoint({ xPx: box.leftPx, yPx: box.topPx }, view);
    assert.equal(corner.xCm, 100);
    assert.equal(corner.yCm, view === flat ? 100 : 200);
  }
});

test('a bed is named just outside its top edge, as seen on the screen', () => {
  assert.deepEqual(place([wide]).get('wide'), {
    start: { xCm: 100, yCm: 100 - 6 - BED_NAME_HEIGHT_PX },
    rotationDeg: 0,
    widthPx: 60,
    inside: null,
  });
  const upright = place([wide], { view: turned }).get('wide');
  assert.equal(upright.rotationDeg, -90, 'level with the screen');
  assert.equal(upright.start.xCm, 100 - 6 - BED_NAME_HEIGHT_PX);
  assert.equal(upright.inside, null);
});

test('with something above it a tall bed is named up its side, and any bed inside its edge at last', () => {
  const tall = { id: 'tall', xCm: 100, yCm: 100, widthCm: 80, lengthCm: 300 };
  const above = { id: 'above', xCm: 100, yCm: 0, widthCm: 400, lengthCm: 100 };
  const beside = place([tall], { others: [above] }).get('tall');
  assert.equal(beside.rotationDeg, -90);
  assert.equal(beside.start.xCm, 100 - 6 - BED_NAME_HEIGHT_PX);
  assert.equal(beside.inside, null);
  const left = { id: 'left', xCm: 0, yCm: 100, widthCm: 100, lengthCm: 300 };
  assert.equal(place([tall], { others: [above, left] }).get('tall').inside, 'left');
  assert.equal(place([wide], { others: [above] }).get('wide').inside, 'top');
  assert.equal(place([{ ...wide, yCm: 0 }]).get('wide').inside, 'top', 'not past the edge of the garden');
});

test('a long name keeps clear of the next bed and of its name', () => {
  const beds = [0, 1, 2].map((index) => ({
    id: `${index}`,
    xCm: 100 + index * 90,
    yCm: 100,
    widthCm: 80,
    lengthCm: 80,
  }));
  const places = [...place(beds, { widthPx: 85 }).values()];
  assert.deepEqual(
    places.map((item) => item.inside),
    [null, null, null],
  );
  const long = [...place(beds, { widthPx: 200 }).values()];
  assert.equal(long[0].widthPx, 200);
  assert.ok(long[1].widthPx < 200, 'the next is cut or goes inside');
  const boxes = long.map((item) => ({
    leftPx: item.start.xCm,
    topPx: item.start.yCm,
    widthPx: item.widthPx,
    heightPx: BED_NAME_HEIGHT_PX,
  }));
  for (const [index, box] of boxes.entries())
    for (const other of boxes.slice(index + 1)) assert.equal(boxesOverlap(box, other), false);
});
