/*
 * Spent plants: one that died or came to the end of its cycle stands where it grew, with its
 * state, and is counted apart from the living; a draft holds no marks, shows those of the recorded
 * garden and names the plants it takes out, whose places are then empty.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { previewPlan, plantTotalsByCrop, livingPlants } = await loadModule(
  'src/domain/layout/planPreview.ts',
  'spent-preview',
);

const { validateAreaPlan } = await loadModule('src/domain/layout/areaPlanValidation.ts', 'spent-validation');

const { withRecordedMarks, withRecordedBedMarks, withoutSpentPlants, withRemovedPlants, withoutBedMarks, spentText } =
  await loadModule('src/domain/layout/spentPlants.ts', 'spent-plants');

const { withStandingPlants } = await loadModule('src/domain/layout/standingPlants.ts', 'spent-standing');
const { replantedArea } = await loadModule('src/domain/layout/areaPlan.ts', 'spent-areas');
const { gardenTotals } = await loadModule('src/domain/layout/gardenTotals.ts', 'spent-totals');
const { outcomeLayout, outcomeTakes } = await loadModule('src/domain/records/plantOutcomes.ts', 'spent-outcomes');

const { drawPlantingMarks } = await loadModule(
  'src/features/layout-editor/planting/utils/plantingMarksDrawing.ts',
  'spent-marks',
);

after(cleanupModules);

// One row of three plants.
const row = (values = {}) => patternArea('single', { id: 'a', widthCm: 50, lengthCm: 100, rowCount: 1, ...values });
const [first, second, third] = ['0:0:0', '0:0:1', '0:0:2'];
const marks = { [first]: 'dead', [second]: 'finished' };
const preview = (...areas) => previewPlan(patternPlan(...areas), bed);
const states = ({ points }) => points.map(({ positionId, state }) => [positionId, state ?? 'living']);
const t = (key, { count }) => `${count} ${key}`;

test('a spent plant keeps its place and its state', () => {
  const shown = preview(row({ spentPlantPositions: marks }));
  assert.deepEqual(states(shown), [
    [first, 'dead'],
    [second, 'finished'],
    [third, 'living'],
  ]);
  assert.equal(shown.emptyPlaces.length, 0);
  // The crop still fills its rows: one region, not one for each plant.
  assert.equal(shown.areas.get('a').regions.length, 1);
});

test('only the living are counted as plants, the dead and the finished each apart', () => {
  const shown = preview(row({ spentPlantPositions: marks }));
  const { plants, dead, finished, rows, components } = shown.areas.get('a');
  assert.deepEqual([plants, dead, finished, rows], [1, 1, 1, 1]);
  assert.deepEqual(
    components.map((count) => [count.plants, count.dead, count.finished]),
    [[1, 1, 1]],
  );
  assert.equal(livingPlants(shown.points), 1);
  const [total] = plantTotalsByCrop(shown);
  assert.deepEqual([total.plants, total.dead, total.finished, total.areas], [1, 1, 1, 1]);
});

test('a count says its spent plants each kind with its number, nothing when it has none', () => {
  const [total] = plantTotalsByCrop(preview(row({ spentPlantPositions: marks })));
  assert.equal(spentText(t, total), '1 editor.deadPlants · 1 editor.finishedPlants');
  assert.equal(spentText(t, preview(row()).areas.get('a')), '');
});

test('planned, every position is a plant like any other', () => {
  assert.deepEqual(
    states(previewPlan(patternPlan(row({ spentPlantPositions: marks })), bed, { planned: true })).map(
      ([, state]) => state,
    ),
    ['living', 'living', 'living'],
  );
});

test('an area with only spent plants left counts no plant, and still shows them', () => {
  const shown = preview(row({ occupiedPlantPositions: [first], spentPlantPositions: { [first]: 'dead' } }));
  const area = shown.areas.get('a');
  assert.deepEqual([area.plants, area.dead, area.points.length, area.emptyPlaces.length], [0, 1, 1, 2]);
  assert.deepEqual(
    area.components.map((count) => [count.plants, count.dead]),
    [[0, 1]],
  );
});

test('the totals of a garden count the living plants of a crop apart from its dead', () => {
  const totals = gardenTotals([{ ...bed, areaPlan: patternPlan(row({ spentPlantPositions: marks })) }]);
  assert.deepEqual([totals.totalPlants, totals.crops[0].plants, totals.crops[0].dead], [1, 1, 1]);
});

test('the places of the plants a draft takes out are empty', () => {
  const shown = preview(row({ removedPlantPositions: [first, second] }));
  assert.deepEqual(states(shown), [[third, 'living']]);
  assert.deepEqual(
    shown.emptyPlaces.map(({ positionId }) => positionId),
    [first, second],
  );
  assert.equal(shown.areas.get('a').plants, 1);
  const partly = preview(row({ occupiedPlantPositions: [first, third], removedPlantPositions: [first] }));
  assert.deepEqual(states(partly), [[third, 'living']]);
});

test('marks and removals name positions of the pattern, and marks only planted ones', () => {
  const valid = (values) => validateAreaPlan(patternPlan(row(values)), bed);
  assert.equal(valid({ spentPlantPositions: marks, removedPlantPositions: [third] }), null);
  assert.equal(valid({ occupiedPlantPositions: [first], spentPlantPositions: { [first]: 'dead' } }), null);
  for (const wrong of [
    { spentPlantPositions: {} },
    { spentPlantPositions: { [first]: 'removed' } },
    { spentPlantPositions: { '0:1:0': 'dead' } },
    { spentPlantPositions: [first] },
    { occupiedPlantPositions: [first], spentPlantPositions: { [second]: 'dead' } },
    { removedPlantPositions: [] },
    { removedPlantPositions: [first, first] },
    { removedPlantPositions: ['first'] },
  ])
    assert.deepEqual(valid(wrong), { key: 'planting.validation.invalidArea' }, JSON.stringify(wrong));
});

// The garden as recorded, with two of the three plants spent, and the plan a draft holds of it.
const recorded = [row({ spentPlantPositions: marks })];
const draftPlan = patternPlan(row());

// The marks a draft's area shows, the garden recorded as `was`.
const marksOf = (area, was = recorded) => withRecordedMarks(patternPlan(area), was).areas[0].spentPlantPositions;

test('a draft shows the marks of the recorded garden on the plants it still has', () => {
  assert.deepEqual(withRecordedMarks(draftPlan, recorded).areas[0].spentPlantPositions, marks);
  // Not on a plant the draft takes out or no longer has.
  assert.deepEqual(marksOf(row({ removedPlantPositions: [first] })), { [second]: 'finished' });
  assert.deepEqual(marksOf(row({ occupiedPlantPositions: [first, third] })), { [first]: 'dead' });
});

test('an area whose rows or size changed in the draft, or that the record does not have, shows no mark', () => {
  assert.equal(marksOf(row({ lengthCm: 120 })), undefined);
  assert.equal(marksOf(row({ rowSpacingCm: 30 })), undefined);
  assert.equal(marksOf(row({ id: 'b' })), undefined);
});

test('what only a draft sets on an area leaves its marks shown', () => {
  assert.deepEqual(marksOf(row({ succession: { turns: 2 }, name: 'Lettuces', xCm: 10 })), marks);
});

test('marks a draft was left with are not shown', () => {
  assert.equal(marksOf(row({ spentPlantPositions: marks }), [row()]), undefined);
});

test('the plan shown with its marks is the same one for the same recorded areas', () => {
  const shown = withRecordedMarks(draftPlan, recorded);
  assert.equal(withRecordedMarks(draftPlan, recorded), shown, 'the same plan for the same recorded areas');
});

test('a plan with no marks to show is the plan itself', () => {
  assert.equal(withRecordedMarks(draftPlan, undefined), draftPlan);
  assert.equal(withRecordedMarks(draftPlan, [row()]), draftPlan);
});

test('the beds of a draft show the marks of the same beds of the recorded garden', () => {
  const beds = [{ ...bed, areaPlan: draftPlan }];
  const recordedBeds = [{ id: bed.id, areaPlan: patternPlan(...recorded) }];
  assert.deepEqual(withRecordedBedMarks(beds, recordedBeds)[0].areaPlan.areas[0].spentPlantPositions, marks);
  assert.equal(withRecordedBedMarks(beds, recordedBeds), withRecordedBedMarks(beds, recordedBeds));
  assert.equal(withRecordedBedMarks(beds, [{ id: bed.id }]), beds);
});

test('a draft starts from the beds of the recorded garden without their marks', () => {
  const recordedBeds = [{ id: bed.id, areaPlan: patternPlan(...recorded) }];
  assert.deepEqual(withoutBedMarks(recordedBeds)[0].areaPlan.areas[0], row());
});

test('a draft takes the spent plants out by naming them, and puts them back', () => {
  const out = withoutSpentPlants(row({ removedPlantPositions: [third] }), marks);
  assert.deepEqual(out.removedPlantPositions, [first, second, third]);
  assert.equal(withoutSpentPlants(row(), {}).removedPlantPositions, undefined);
  assert.deepEqual(withRemovedPlants(out), row());
});

test('an area planted again has its pattern whole, with no plant taken out', () => {
  assert.deepEqual(
    replantedArea(row({ id: 'a', removedPlantPositions: [first], spentPlantPositions: marks })).pattern,
    row().pattern,
  );
  assert.equal('removedPlantPositions' in replantedArea(row({ removedPlantPositions: [first] })), false);
});

test('the plants a draft took out stay out while the rows are laid the same way', () => {
  // Rows laid another way no longer have those positions.
  const before = row({ removedPlantPositions: [first] });
  assert.equal(withStandingPlants(before, { ...before, name: 'Lettuces' }, bed).removedPlantPositions.length, 1);
  assert.equal('removedPlantPositions' in withStandingPlants(before, { ...before, rowSpacingCm: 30 }, bed), false);
});

test('an outcome takes living plants, a harvest also those at the end of their cycle, nothing a dead one', () => {
  const recorded = { ...bed, areaPlan: patternPlan(row({ spentPlantPositions: marks })) };
  assert.deepEqual(
    outcomeLayout(recorded, 'a').points.map(({ positionId }) => positionId),
    [second, third],
  );
  const takes = (state) => ['picked', 'harvested', 'dead', 'finished'].filter((kind) => outcomeTakes(kind, state));
  assert.deepEqual(takes(undefined), ['picked', 'harvested', 'dead', 'finished']);
  assert.deepEqual(takes('finished'), ['harvested']);
  assert.deepEqual(takes('dead'), []);
});

test('a dead plant is drawn as a cross and one at the end of its cycle as a faded dot in a ring', () => {
  const calls = [];
  const context = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args) =>
          calls.push([name, ...args]),
      set: (_, name, value) => calls.push(['set', name, value]) > 0,
    },
  );
  const point = (positionId, xCm, state) => ({
    xCm,
    yCm: 10,
    areaId: 'a',
    rowIndex: 0,
    positionId,
    crop: { id: 'leek' },
    state,
  });
  drawPlantingMarks(context, {
    dark: false,
    pixelsPerCm: 1,
    cropColor: () => 'green',
    plants: { points: [point(first, 10, 'dead'), point(second, 20, 'finished'), point(third, 30)] },
  });
  const named = (name) => calls.filter(([call]) => call === name);
  // The living dot and the ring of the finished one are circles; the dead one is two strokes.
  assert.deepEqual(
    named('arc').map(([, xCm, , radius]) => [xCm, radius]),
    [
      [30, 2.5],
      [20, 3.5],
    ],
  );
  assert.deepEqual(
    named('lineTo').map(([, xCm, yCm]) => [xCm, yCm]),
    [
      [13.5, 13.5],
      [6.5, 13.5],
    ],
  );
  assert.deepEqual(
    calls.filter(([call, name]) => call === 'set' && name === 'globalAlpha').map(([, , value]) => value),
    [0.4],
  );
});
