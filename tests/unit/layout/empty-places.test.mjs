/*
 * Empty places of a draft: which of the faint rings can be planted again, what an area becomes
 * with a plant at some of them, and how the bed editor's tool chooses them.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { previewPlan } = await loadModule('src/domain/layout/planPreview.ts', 'empty-preview');
const { replantablePlaces, withReplantedPlaces } = await loadModule('src/domain/layout/emptyPlaces.ts', 'empty-places');
const { validateAreaPlan } = await loadModule('src/domain/layout/areaPlanValidation.ts', 'empty-validation');

const { chosenPlaces, toggledPlace, everyPlace, placesByArea, pickedPlaces } = await loadModule(
  'src/features/layout-editor/bed/utils/replanting.ts',
  'empty-replanting',
);

after(cleanupModules);

// One row of three plants.
const row = (values = {}) => patternArea('single', { id: 'a', widthCm: 50, lengthCm: 100, rowCount: 1, ...values });
const [first, second, third] = ['0:0:0', '0:0:1', '0:0:2'];
const all = [first, second, third];
const place = (areaId, positionId) => ({ areaId, positionId });
const empty = (plan) => previewPlan(plan, bed).emptyPlaces;
const positions = (places) => places.map(({ areaId, positionId }) => `${areaId} ${positionId}`);

test('the empty places of an area are those without a plant while another of its plants stands', () => {
  assert.deepEqual(positions(empty(patternPlan(row({ occupiedPlantPositions: [first] })))), [
    `a ${second}`,
    `a ${third}`,
  ]);
  assert.deepEqual(empty(patternPlan(row())), []);
  assert.deepEqual(empty(patternPlan(row({ occupiedPlantPositions: [] }))), [], 'an area with no plant shows no ring');
});

test('a place whose plant the draft takes out is planted again only once the plant is gone from the garden', () => {
  const plan = patternPlan(row({ removedPlantPositions: [second, third] }));
  const places = empty(plan);
  assert.deepEqual(positions(places), [`a ${second}`, `a ${third}`]);
  assert.deepEqual(positions(replantablePlaces(plan, places)), [`a ${second}`, `a ${third}`], 'nothing recorded');
  assert.deepEqual(replantablePlaces(plan, places, [row()]), [], 'both still stand in the garden');
  assert.deepEqual(
    positions(replantablePlaces(plan, places, [row({ occupiedPlantPositions: [first, third] })])),
    [`a ${second}`],
    'the second was harvested since',
  );
});

test('an area takes a plant at the places chosen, in the order of its rows, and lists none when it is full', () => {
  const area = row({ occupiedPlantPositions: [first] });
  const replanted = withReplantedPlaces(area, [third], all);
  assert.deepEqual(replanted.occupiedPlantPositions, [first, third]);
  assert.equal(validateAreaPlan(patternPlan(replanted), bed), null);
  const full = withReplantedPlaces(area, [third, second], all);
  assert.equal('occupiedPlantPositions' in full, false);
});

test('an area with no place chosen stays the area it is', () => {
  const area = row({ occupiedPlantPositions: [first] });
  assert.equal(withReplantedPlaces(area, [], all), area, 'nothing chosen changes nothing');
});

test('a plant the draft took out comes back with its place, and the others it takes out stay out', () => {
  const area = row({ removedPlantPositions: [second, third] });
  const replanted = withReplantedPlaces(area, [second], all);
  assert.deepEqual(replanted.removedPlantPositions, [third]);
  assert.equal('occupiedPlantPositions' in replanted, false);
  assert.equal('removedPlantPositions' in withReplantedPlaces(area, [second, third], all), false);
});

test('only a row area has places to plant again', () => {
  const { pattern, rowCount, ...ground } = row();
  const bare = { ...ground, kind: 'unplanted' };
  assert.equal(withReplantedPlaces(bare, [first], all), bare);
});

test('the tool takes a place on a tap and leaves it out on the next', () => {
  const chosen = toggledPlace([], { ...place('a', second), crop: {}, xCm: 1 });
  assert.deepEqual(chosen, [place('a', second)], 'only the area and the position are kept');
  assert.deepEqual(toggledPlace(chosen, place('a', third)), [place('a', second), place('a', third)]);
  assert.deepEqual(toggledPlace(chosen, place('a', second)), []);
});

test('all the empty places are those of the areas touched, or of the whole bed while none is', () => {
  const places = [place('a', second), place('a', third), place('b', first)];
  assert.deepEqual(everyPlace([], places), places);
  assert.deepEqual(everyPlace([place('a', third)], places), [place('a', second), place('a', third)]);
});

test('a place chosen that is no longer empty is left out', () => {
  const chosen = [place('a', second), place('b', first), place('a', third)];
  assert.deepEqual(chosenPlaces(chosen, [place('a', second), place('b', first)]), [
    place('a', second),
    place('b', first),
  ]);
  assert.deepEqual(chosenPlaces(undefined, chosen), []);
});

test('the places chosen go by area', () => {
  const chosen = [place('a', second), place('b', first), place('a', third)];
  assert.deepEqual(
    [...placesByArea(chosen)],
    [
      ['a', [second, third]],
      ['b', [first]],
    ],
  );
  assert.deepEqual([...pickedPlaces(chosen).get('a')], [second, third]);
});
