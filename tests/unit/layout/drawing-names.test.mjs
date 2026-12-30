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
  areaNamePlaces,
  areaPlantNames,
  bedNamePlaces,
  BED_NAME_HEIGHT_PX,
  boxesOverlap,
  catalogueText,
  emptyTranslations,
  fittedAreaName,
  fittedAreaNumber,
  planPoint,
  planRect,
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

test('an area planted in turns has its name marked, whole or cut, for as long as the name has room', () => {
  assert.deepEqual(names(rows({ succession: { turns: 3 } })).inTurns, true);
  const inTurns = { inTurns: true };
  assert.equal(fit(['Winter onion'], [200, 80], { ...inTurns, cultivars: 'Red' }), '↻\u00a0Winter onion / Red');
  assert.equal(fit(['Winter onion'], [70, 80], inTurns), '↻\u00a0Winter / onion', 'never the mark alone on a line');
  assert.equal(fit(['Carrot', 'Winter onion', 'Bean'], [80, 20], inTurns), '↻\u00a0Carrot +2');
  assert.equal(fit(['Winteronion'], [40, 14], inTurns), '↻\u00a0Win…');
  assert.equal(fit(['Winteronion'], [30, 14], inTurns), 'Win…', 'the name comes before the mark');
});

test('ground with nothing in it, and a crop not chosen yet, have no name', () => {
  assert.deepEqual(names(unplanted({ name: 'Corner' })).crops, []);
  assert.deepEqual(names(rows({ occupiedPlantPositions: [] })).crops, []);
  assert.deepEqual(names(rows({ crop: { ...snapshot, id: '' } })).crops, []);
});

// Every letter as wide as half its size, so a width is easy to work out.
const measure = (text, fontSizePx) => (text.length * fontSizePx) / 2;

const fit = (crops, [widthPx, heightPx], { cultivars = '', ...values } = {}) => {
  const label = fittedAreaName({ crops, cultivars, ...values }, { widthPx, heightPx }, measure);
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
  assert.equal(fit(['Winter onion'], [14, 12]), null);
  assert.equal(fit([], [200, 80]), null);
  assert.equal(fittedAreaNumber('7', { widthPx: 14, heightPx: 12 }, measure).lines[0].text, '7');
  assert.equal(fittedAreaNumber('7', { widthPx: 5, heightPx: 5 }, measure), null);
});

// A box on the screen: left, top, width and height.
const box = (leftPx, topPx, widthPx, heightPx) => ({ leftPx, topPx, widthPx, heightPx });
const longBed = box(0, 0, 1000, 100);
const tallBed = box(0, 0, 100, 1000);

const around = (bed, room = 100) =>
  box(bed.leftPx - room, bed.topPx - room, bed.widthPx + 2 * room, bed.heightPx + 2 * room);

const beside = (area, { bed = longBed, seen = around(bed), crops = ['Tomato'], cultivars = '' } = {}) =>
  areaNamePlaces([{ id: 'a', box: area, names: { crops, cultivars }, number: '7' }], { bed, seen }, measure).get('a') ??
  null;

const text = ({ name }) => name.lines.map((line) => line.text).join(' / ');

test('on its own drawing a bed has the names just outside the edge their area touches', () => {
  const above = beside(box(100, 0, 200, 50));
  assert.equal(above.outside, true);
  assert.equal(above.box.topPx + above.box.heightPx, -6, 'clear of the resize handles');
  assert.equal(above.box.leftPx + above.box.widthPx / 2, 200, 'over the middle of its area');
  assert.equal(beside(box(100, 50, 200, 50)).box.topPx, 106, 'below the bed');
  assert.equal(beside(box(960, 30, 40, 40)).box.leftPx, 1006, 'right of the bed');
  const left = beside(box(0, 30, 40, 40));
  assert.equal(left.box.leftPx + left.box.widthPx, -6, 'left of the bed');
  // An area across a bed that stands tall on the screen is named at its side, where the room is.
  assert.equal(beside(box(0, 200, 100, 60), { bed: tallBed }).box.leftPx, 106);
  assert.equal(beside(box(0, 0, 50, 60), { bed: tallBed }).box.leftPx < 0, true, 'the left half, at the left');
});

test('a name wider than its area stays level and whole, with a line to the area', () => {
  const place = beside(box(100, 0, 30, 100), { crops: ['Winter onion'], cultivars: 'Rossa lunga · F1' });
  assert.equal(text(place), 'Winter / onion / Rossa lunga / F1');
  assert.equal(place.name.upright, false);
  assert.ok(place.box.widthPx > 30);
  assert.deepEqual(place.line, [
    { xPx: 115, yPx: 0 },
    { xPx: 115, yPx: -6 },
  ]);
  assert.equal(beside(box(100, 0, 300, 100)).line, undefined, 'a name in its own stretch needs none');
});

test('names of narrow areas side by side never meet, nor does the line of one cross another', () => {
  for (const bed of [longBed, tallBed])
    for (const step of [18, 32, 54, 90]) {
      const areas = Array.from({ length: 6 }, (_, index) => ({
        id: `${index}`,
        box: bed === longBed ? box(200 + index * step, 0, step, 100) : box(0, 200 + index * step, 100, step),
        names: { crops: ['Aubergine'], cultivars: index % 2 ? 'Violetta lunga · F1' : '' },
        number: `${index + 1}`,
      }));
      const places = [...areaNamePlaces(areas, { bed, seen: around(bed, 400) }, measure).values()];
      assert.equal(places.length, 6);
      const lines = places.flatMap(({ line: [from, to] = [] }) =>
        from
          ? [
              box(
                Math.min(from.xPx, to.xPx),
                Math.min(from.yPx, to.yPx),
                Math.abs(from.xPx - to.xPx) || 1,
                Math.abs(from.yPx - to.yPx) || 1,
              ),
            ]
          : [],
      );
      for (const [index, place] of places.entries()) {
        assert.equal(place.outside, true, `${step} px`);
        assert.equal(place.name.upright, false);
        for (const other of places.slice(index + 1)) assert.equal(boxesOverlap(place.box, other.box), false);
        for (const line of lines) assert.equal(boxesOverlap(place.box, line), false, `${step} px`);
      }
    }
});

test('outside a bed the cultivar may take two lines, parted from its format', () => {
  const named = { crops: ['Zucchini'], cultivars: 'Scuro · Aloha F1' };
  assert.equal(text(beside(box(100, 0, 200, 100), named)), 'Zucchini / Scuro · Aloha F1');
  const narrow = beside(box(100, 0, 70, 100), named);
  assert.equal(text(narrow), 'Zucchini / Scuro / Aloha F1');
  assert.equal(narrow.name.upright, false);
});

test('a name goes inside its area when that touches no edge or the edge is out of sight', () => {
  const middle = beside(box(100, 30, 200, 40));
  assert.equal(middle.outside, false);
  assert.equal(middle.box.topPx + middle.box.heightPx / 2, 50);
  // Zoomed in on part of an area: its name stands in the middle of that part.
  const part = beside(box(100, 0, 600, 100), { seen: box(400, 20, 200, 60) });
  assert.equal(part.outside, false);
  assert.equal(part.box.leftPx + part.box.widthPx / 2, 500);
  assert.equal(beside(box(100, 0, 200, 100), { seen: box(400, 0, 200, 100) }), null, 'an area out of sight has none');
});

// What is seen of a long bed when the room above and below it is too little for a name.
const noRoomOutside = box(-100, -5, 1200, 110);

test('with no room outside a name is whole inside its area', () => {
  const whole = beside(box(100, 0, 60, 100), { seen: noRoomOutside, crops: ['Winter onion'] });
  assert.equal(whole.outside, false);
  assert.equal(text(whole), 'Winter / onion');
  assert.equal(whole.name.upright, false, 'level inside too');
});

test('a name with no room outside and too long for its area is cut inside it', () => {
  assert.equal(text(beside(box(100, 0, 40, 100), { seen: noRoomOutside, crops: ['Winteronion'] })), 'Winte…');
});

test('with no room outside, an area too narrow even for a cut name shows its number', () => {
  assert.equal(text(beside(box(100, 0, 15, 100), { seen: noRoomOutside, crops: ['Winter onion'] })), '7');
});

test('an area with no crop to name has no name on the drawing', () => {
  assert.equal(beside(box(100, 0, 200, 100), { crops: [] }), null, 'ground with nothing in it has no name');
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

test('a box of the screen is the rectangle of the plan it shows, in either turn', () => {
  const { id: _id, ...rect } = wide;
  for (const view of [flat, turned, { pixelsPerCm: 0.5, rotationDeg: 90 }]) {
    assert.deepEqual(planRect(screenBox(rect, view), view), rect);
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

const highBed = { id: 'tall', xCm: 100, yCm: 100, widthCm: 80, lengthCm: 300 };
const bedAbove = { id: 'above', xCm: 100, yCm: 0, widthCm: 400, lengthCm: 100 };

test('with something above it a tall bed is named up its side', () => {
  const beside = place([highBed], { others: [bedAbove] }).get('tall');
  assert.equal(beside.rotationDeg, -90);
  assert.equal(beside.start.xCm, 100 - 6 - BED_NAME_HEIGHT_PX);
  assert.equal(beside.inside, null);
});

test('a bed with no room left outside is named inside its edge', () => {
  const left = { id: 'left', xCm: 0, yCm: 100, widthCm: 100, lengthCm: 300 };
  assert.equal(place([highBed], { others: [bedAbove, left] }).get('tall').inside, 'left');
  assert.equal(place([wide], { others: [bedAbove] }).get('wide').inside, 'top');
  assert.equal(place([{ ...wide, yCm: 0 }]).get('wide').inside, 'top', 'not past the edge of the garden');
});

test('a bed’s name keeps clear of a composter’s name, which is on the drawing before it', () => {
  // The name of a composter that stands above the bed, written under it: where the bed's name would go.
  const written = { id: 'bin', ...planRect({ leftPx: 150, topPx: 80, widthPx: 90, heightPx: 18 }, flat) };
  assert.equal(place([wide], { others: [written] }).get('wide').inside, 'top');
  const tall = { id: 'tall', xCm: 100, yCm: 100, widthCm: 80, lengthCm: 300 };
  assert.equal(place([tall], { others: [written] }).get('tall').rotationDeg, -90, 'up its side');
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
