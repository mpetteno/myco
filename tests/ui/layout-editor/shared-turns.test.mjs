import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  act,
  areaBoxes,
  button,
  canvasProps,
  click,
  currentArea,
  emulatePhone,
  latestPlan,
  markedWrong,
  openBed,
  selectArea,
  type,
} from '../../support/ui/layout-editor.mjs';

const crop = (id) => ({ ...rows().pattern.crop, id, name: id });
const strip = (index, values = {}) => rows({ id: `area-${index}`, yCm: index * 50, lengthCm: 50, ...values });
const bedOf = (...areas) => ({ ...bed, areaPlan: areaPlan(...areas) });
const sown = broadcast({ id: 'area-1', yCm: 50, lengthCm: 50 });

const tap = (id) => act(async () => canvasProps().selection.onSelect(id, { openDetails: true }));
const chosen = () => canvasProps().selection.chosenIds;

const list = () => document.getElementById('chosen-areas');

// What the box of each chosen area says: its number and what grows there, then how it is planted.
const ticked = () => [...list().querySelectorAll('label:has(input:checked)')].map((item) => item.textContent);

const turnsOf = (plan) => plan.areas.map(({ succession }) => succession);

// Three strips with Several areas in turns open, and the first and the third chosen on the drawing.
async function chooseTwoOfThree() {
  await openBed(bedOf(strip(0), strip(1), strip(2)), { selectArea: false });
  await click('Several areas in turns');
  await tap('area-0');
  await tap('area-2');
}

test('Several areas in turns opens with its name over the drawing, no area chosen and nothing to apply', async () => {
  await openBed(bedOf(strip(0), strip(1), strip(2)), { selectArea: false });
  await click('Several areas in turns');
  assert.equal(canvasProps().selection.chosenTitle, 'Several areas in turns');
  assert.equal(button('Apply to 0 areas').disabled, true);
});

test('each chosen area says in the list its own plants and the turns they go in, as they are typed', async () => {
  await chooseTwoOfThree();
  const plants = canvasProps().preview.points.filter(({ areaId }) => areaId === 'area-0').length;
  assert.equal(ticked().length, 2);
  assert.match(ticked()[0], new RegExp(`^Area 1 · Type A${plants} plants in \\d turns?: `));
  await type('planting-turns', '2');
  await type('planting-turn-days', '10');
  assert.match(ticked()[0], /in 2 turns: .* · every 10 days$/);
});

test('several areas are planted in turns in one change, each to transplant, with a line that says how many', async () => {
  await chooseTwoOfThree();
  await type('planting-turns', '2');
  await type('planting-turn-days', '10');
  const saves = globalThis.__fixture.saves.length;
  await click('Apply to 2 areas');
  const both = { turns: 2, intervalDays: 10 };
  assert.deepEqual(turnsOf(latestPlan()), [both, undefined, both]);
  assert.equal(globalThis.__fixture.saves.length, saves + 1, 'one change for all of them');
  const { links } = globalThis.__fixture.saves.at(-1).seedbed;
  assert.deepEqual(links.map(({ areaId }) => areaId).sort(), ['area-0', 'area-2'], 'both are transplanted');
  assert.equal(chosen(), undefined);
  assert.match(document.body.textContent, /2 areas planted in turns/);
});

test('one Undo takes the turns of several areas back', async () => {
  await chooseTwoOfThree();
  await type('planting-turns', '2');
  await type('planting-turn-days', '10');
  await click('Apply to 2 areas');
  await click('Undo');
  assert.deepEqual(turnsOf(latestPlan()), [undefined, undefined, undefined]);
});

test('the chosen areas planted in turns go back to one planting', async () => {
  const succession = { turns: 4, intervalDays: 7 };
  await openBed(bedOf(strip(0, { succession }), strip(1, { succession }), strip(2)), { selectArea: false });
  await click('Several areas in turns');
  assert.match(document.body.textContent, /In 4 turns now/);
  await tap('area-0');
  assert.equal(document.getElementById('planting-turns').value, '', 'nothing is entered yet');
  await type('planting-turns', '4');
  assert.equal(button('Apply to 1 area').disabled, false);
  await type('planting-turn-days', '7');
  assert.equal(button('Apply to 1 area').disabled, true);
  assert.match(document.body.textContent, /already have these turns/);
  await tap('area-2');
  assert.equal(button('Apply to 2 areas').disabled, false);
  await click('Plant 1 area all at once');
  assert.deepEqual(turnsOf(latestPlan()), [undefined, succession, undefined]);
  assert.match(document.body.textContent, /1 area planted all at once/);
});

test('each area has the turns of its crop, and the drawing shows them, turned, before they are applied', async () => {
  const guidance = (cropId, turns) => ({ id: cropId, crop_id: cropId, cultivar_id: null, succession_turns: turns });
  await openBed(
    bedOf(strip(0, { crop: crop('lettuce') }), strip(1, { crop: crop('chard') }), strip(2, { crop: crop('leek') })),
    {
      selectArea: false,
      prepare: (fixture) => {
        fixture.references = {
          ...fixture.references,
          plant_guidance: [guidance('lettuce', 2), guidance('chard', 4)],
        };
      },
    },
  );
  assert.equal(canvasProps().selection.showTurns, false);
  await click('Several areas in turns');
  assert.equal(canvasProps().selection.showTurns, true);
  await tap('area-0');
  assert.equal(document.getElementById('planting-turns').placeholder, '2');
  await tap('area-1');
  await tap('area-2');
  assert.equal(document.getElementById('planting-turns').placeholder, '', 'they do not agree');
  await click('Lay the turns the other way');
  const turned = [2, 4, 3].map((turns) => ({ turns, turned: true }));
  assert.deepEqual(turnsOf(canvasProps().plan), turned);
  assert.equal(globalThis.__fixture.saves.length, 0, 'nothing is changed yet');
  await click('Apply to 3 areas');
  assert.deepEqual(turnsOf(latestPlan()), turned);
});

// Three areas whose crops the catalogue sows again every 14 days (lettuce), every 21 (chard) and
// with no interval (leek), with Several areas in turns open.
async function turnsWithIntervals() {
  const guidance = (cropId, days) => ({ id: cropId, crop_id: cropId, cultivar_id: null, succession_days: days });
  await openBed(
    bedOf(strip(0, { crop: crop('lettuce') }), strip(1, { crop: crop('chard') }), strip(2, { crop: crop('leek') })),
    {
      selectArea: false,
      prepare: (fixture) => {
        fixture.references = {
          ...fixture.references,
          plant_guidance: [guidance('lettuce', 14), guidance('chard', 21)],
        };
      },
    },
  );
  await click('Several areas in turns');
}

test('an empty interval stands for the days of each crop: in the field while the areas agree, in the list for each area', async () => {
  await turnsWithIntervals();
  await tap('area-0');
  assert.equal(document.getElementById('planting-turn-days').placeholder, '14');
  await tap('area-1');
  assert.equal(document.getElementById('planting-turn-days').placeholder, '');
  assert.deepEqual(
    ticked().map((text) => /every \d+ days/.exec(text)?.[0]),
    ['every 14 days', 'every 21 days'],
  );
});

test('the chosen areas whose crop has no interval are named, until one is typed', async () => {
  await turnsWithIntervals();
  await tap('area-0');
  await tap('area-1');
  await tap('area-2');
  assert.match(document.body.textContent, /no interval for the areas: 3\./);
  await type('planting-turn-days', '9');
  assert.doesNotMatch(document.body.textContent, /no interval/);
});

test('several areas without an interval are named as a list', async () => {
  await openBed(bedOf(strip(0, { crop: crop('lettuce') }), strip(1, { crop: crop('chard') }), strip(2)), {
    selectArea: false,
    prepare: (fixture) => {
      fixture.references = { ...fixture.references, plant_guidance: [] };
    },
  });
  await click('Several areas in turns');
  await tap('area-0');
  await tap('area-1');
  assert.match(document.body.textContent, /no interval for the areas: 1 and 2\./);
});

test('a broadcast area says it has no turns and cannot be chosen for them, on the drawing or with all the others', async () => {
  await openBed(bedOf(strip(0), sown, strip(2)), { selectArea: false });
  await click('Several areas in turns');
  await tap('area-1');
  assert.deepEqual(chosen(), []);
  assert.deepEqual(
    areaBoxes().map((box) => box.disabled),
    [false, false, true, false],
  );
  assert.match(document.body.textContent, /Broadcast sowing has no turns/);
  await act(async () => areaBoxes()[0].click());
  assert.deepEqual(chosen(), ['area-0', 'area-2']);
  assert.equal(areaBoxes()[0].checked, true);
});

test('wrong turns are marked and are not applied', async () => {
  await openBed(bedOf(strip(0), sown, strip(2)), { selectArea: false });
  await click('Several areas in turns');
  await act(async () => areaBoxes()[0].click());
  await type('planting-turns', '1');
  assert.equal(markedWrong('planting-turns'), true);
  assert.equal(button('Apply to 2 areas').disabled, true);
});

test('the areas chosen stay chosen from one tool to the other, each tool with those it can take', async () => {
  await openBed(bedOf(strip(0), sown, strip(2)), { selectArea: false });
  await selectArea('area-0');
  await act(async () => canvasProps().selection.onSelectAlso('area-1'));
  assert.equal(canvasProps().selection.chosenTitle, 'Mulch several areas');
  await click('Several areas in turns');
  assert.deepEqual(chosen(), ['area-0'], 'the broadcast area is not for turns');
  await click('Mulch several areas');
  assert.deepEqual(chosen(), ['area-0', 'area-1']);
});

test('Shift and a click on another area open the tool used last, on the area selected and the one clicked', async () => {
  await openBed(bedOf(strip(0), sown, strip(2)), { selectArea: false });
  await click('Several areas in turns');
  await act(async () => canvasProps().selection.onSelect(null));
  assert.equal(chosen(), undefined);
  await selectArea('area-2');
  assert.equal(currentArea().id, 'area-2');
  await act(async () => canvasProps().selection.onSelectAlso('area-0'));
  assert.equal(canvasProps().selection.chosenTitle, 'Several areas in turns');
  assert.deepEqual(chosen(), ['area-2', 'area-0']);
});

test('on a phone the areas are chosen on the drawing, and the turns entered after', async () => {
  const restore = emulatePhone();
  try {
    await openBed(bedOf(strip(0), strip(1)), { locale: 'it', selectArea: false });
    await click('Più aree a scalare');
    assert.equal(document.querySelector('dialog[open]'), null);
    await tap('area-0');
    await tap('area-1');
    await click('2 aree a scalare');
    assert.ok(document.querySelector('dialog[open]'));
    assert.equal(list().open, true, 'the form covers the drawing, so it lists the areas');
    await click('Applica a 2 aree');
    assert.deepEqual(turnsOf(latestPlan()), [{ turns: 3 }, { turns: 3 }]);
    assert.equal(document.querySelector('dialog[open]'), null);
  } finally {
    restore();
  }
});

test('on a computer, where the drawing shows the areas chosen, their list starts closed', async () => {
  await openBed(bedOf(strip(0), strip(1)), { selectArea: false });
  await click('Several areas in turns');
  await tap('area-1');
  assert.equal(list().open, false);
  assert.equal(list().querySelector('summary').textContent, 'Areas · 1 chosen');
  assert.ok(document.getElementById('chosen-areas-all'), 'all of them can still be chosen at once');
  await click('Mulch several areas');
  assert.equal(list().open, false);
});

test('a bed without rows has nothing to plant in turns', async () => {
  await openBed(bedOf(sown));
  assert.equal(button('Several areas in turns').disabled, true);
});
