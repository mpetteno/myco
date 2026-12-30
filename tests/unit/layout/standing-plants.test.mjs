/*
 * What a changed planting leaves standing in a row area: the positions a harvest or a loss left
 * planted hold for the crops that stay, never for a crop planted after them.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, component, patternArea } from '../../support/fixtures/patterns.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { withStandingPlants, plantPlaces, standsAsRecorded } = await loadModule(
  'src/domain/layout/standingPlants.ts',
  'standing-plants',
);

after(cleanupModules);

const garlic = { kind: 'single', crop: component('garlic').crop, plantSpacingCm: 15 };
const positions = (area) => plantPlaces(area, bed).map((place) => place.positionId);

test('another crop in an area with no plant left takes every position', () => {
  const harvested = patternArea('single', { occupiedPlantPositions: [] });
  const replanted = withStandingPlants(harvested, { ...harvested, pattern: garlic }, bed);
  assert.equal('occupiedPlantPositions' in replanted, false);
  assert.deepEqual(replanted.pattern, garlic);
});

test('the same crop in other rows of an area with no plant left is planted anew too', () => {
  const harvested = patternArea('single', { occupiedPlantPositions: [] });
  const replanted = withStandingPlants(harvested, { ...harvested, rowSpacingCm: 50 }, bed);
  assert.equal('occupiedPlantPositions' in replanted, false);
});

test('mulch and a move leave an area with no plant as it was recorded', () => {
  const harvested = patternArea('single', { occupiedPlantPositions: [] });
  const moved = { ...harvested, xCm: 50, mulch: [{ id: 'layer' }] };
  assert.equal(withStandingPlants(harvested, moved, bed), moved);
});

test('another crop in a partly harvested area of one crop takes every position', () => {
  const partly = patternArea('single', { occupiedPlantPositions: ['0:0:0', '1:0:1'] });
  const replanted = withStandingPlants(partly, { ...partly, pattern: garlic }, bed);
  assert.equal('occupiedPlantPositions' in replanted, false);
});

test('new distances for the crop that stands keep its plants', () => {
  const partly = patternArea('single', { occupiedPlantPositions: ['0:0:0'] });
  const wider = { ...partly, rowSpacingCm: 50 };
  assert.equal(withStandingPlants(partly, wider, bed), wider);
});

test('one crop of a mixed row replaced after its harvest is planted, and the other keeps its plants and gaps', () => {
  // Row 0 held crop a, all harvested; row 1 holds crop b with its first plant dead.
  const all = positions(patternArea('alternating'));
  const ofB = all.filter((position) => position.startsWith('1:1:'));
  const mixed = patternArea('alternating', { occupiedPlantPositions: ofB.slice(1) });
  const [a, b] = mixed.pattern.components;
  const pattern = { ...mixed.pattern, components: [{ ...a, crop: component('c').crop }, b] };
  const { occupiedPlantPositions } = withStandingPlants(mixed, { ...mixed, pattern }, bed);
  assert.deepEqual([...occupiedPlantPositions].sort(), all.filter((position) => position !== ofB[0]).sort());
});

test('while the new rows cannot be laid out the plants standing are kept', () => {
  const partly = patternArea('alternating', { occupiedPlantPositions: ['1:1:0'] });
  const [a, b] = partly.pattern.components;
  const blank = { ...a, crop: { ...a.crop, id: '', name: '' } };
  const unfinished = { ...partly, pattern: { ...partly.pattern, components: [blank, b] } };
  assert.equal(withStandingPlants(partly, unfinished, bed), unfinished);
});

test('a crop that stands in the garden needs no planting, until the draft has a plant where the garden has none', () => {
  const area = patternArea('alternating');
  const [first, second] = positions(area);
  assert.equal(standsAsRecorded(area, 'crop-a'), false, 'the garden is not read, or has no such bed');
  assert.equal(standsAsRecorded(area, 'crop-a', [area]), true);
  assert.equal(standsAsRecorded(area, 'garlic', [area]), false, 'a crop new to the area');
  assert.equal(standsAsRecorded(area, 'crop-a', [{ ...area, id: 'other' }]), false);
  assert.equal(standsAsRecorded(area, 'crop-a', [{ ...area, kind: 'unplanted' }]), false);
  const harvested = { ...area, occupiedPlantPositions: [first] };
  assert.equal(standsAsRecorded(harvested, 'crop-a', [harvested]), true);
  assert.equal(standsAsRecorded({ ...harvested, occupiedPlantPositions: [] }, 'crop-a', [harvested]), true);
  assert.equal(
    standsAsRecorded({ ...harvested, occupiedPlantPositions: [first, second] }, 'crop-a', [harvested]),
    false,
  );
  assert.equal(standsAsRecorded(area, 'crop-a', [harvested]), false, 'every place is planted again');
});
