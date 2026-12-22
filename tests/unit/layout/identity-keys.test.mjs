/*
 * The keys that name a crop, a picker's choice and an area: each is built in one place, and
 * what is built can be read back.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const planting = {
  ...(await loadModule('src/domain/layout/cropSnapshot.ts', 'identity-snapshot')),
  ...(await loadModule('src/domain/layout/pickerKey.ts', 'identity-picker')),
};

const areas = await loadModule('src/domain/layout/areaPlan.ts', 'identity-areas');
const colors = await loadModule('src/domain/layout/cropColors.ts', 'identity-colors');

after(cleanupModules);

const family = { id: 'family-a', name: 'Family A', version: 3, plantSpacingCm: 30, rowSpacingCm: 40 };
const crop = { id: 'crop-a', name: 'Leek', familyId: 'family-a', version: 2, plantSpacingCm: null, rowSpacingCm: null };

const early = {
  id: 'cultivar-a',
  cropId: 'crop-a',
  name: 'Early',
  version: 5,
  plantSpacingCm: 20,
  rowSpacingCm: null,
};

const catalogue = { families: [family], plants: [crop], cultivars: [early], rules: [] };

test('a picker key is read back as the choice it was built from', () => {
  for (const kind of ['crop', 'cultivar', 'mixture'])
    assert.deepEqual(planting.parsePickerKey(planting.pickerKey(kind, 'some-id')), { kind, id: 'some-id' });
  // The spellings the pickers and the suggestions have always used.
  assert.equal(planting.pickerKey('crop', 'crop-a'), 'crop-a');
  assert.equal(planting.pickerKey('cultivar', 'cultivar-a'), 'cultivar:cultivar-a');
  assert.equal(planting.pickerKey('mixture', 'mix-a'), 'mixture:mix-a');
});

test('a picker key gives the crop or the cultivar it names, as the catalogue has it', () => {
  const plain = planting.snapshotFromPickerKey(planting.pickerKey('crop', 'crop-a'), catalogue);
  assert.deepEqual(plain, planting.snapshotPlant(crop, catalogue));
  assert.equal(plain.cultivarId, undefined);

  const cultivar = planting.snapshotFromPickerKey(planting.pickerKey('cultivar', 'cultivar-a'), catalogue);
  assert.deepEqual(cultivar, planting.snapshotPlant(crop, catalogue, early));
  assert.equal(cultivar.cultivarName, 'Early');
  assert.equal(cultivar.plantSpacingCm, 20);
});

test('a picker key the catalogue cannot answer gives no crop', () => {
  assert.equal(planting.snapshotFromPickerKey('crop-b', catalogue), undefined);
  assert.equal(planting.snapshotFromPickerKey('cultivar:cultivar-b', catalogue), undefined);
  // A mixture is not a crop, and no catalogue means no crop.
  assert.equal(planting.snapshotFromPickerKey('mixture:mix-a', catalogue), undefined);
  assert.equal(planting.snapshotFromPickerKey('crop-a', null), undefined);
});

test("a crop's colour key keeps its text, so no crop changes colour", () => {
  assert.equal(colors.cropColorKey({ id: 'crop-a' }), '["crop-a",null]');
  assert.equal(colors.cropColorKey({ id: 'crop-a', cultivarId: 'cultivar-a' }), '["crop-a","cultivar-a"]');
  // The colours are given out by this key: two crops, two places in the palette's order.
  const map = colors.createCropColorMap(
    colors.cropColorKeys([{ id: 'crop-a' }, { id: 'crop-a', cultivarId: 'cultivar-a' }]),
  );
  assert.deepEqual([...map.keys()], ['["crop-a","cultivar-a"]', '["crop-a",null]']);
});

test('the key of an area names its bed and the area', () => {
  assert.equal(areas.areaKey({ bedId: 'bed-a', areaId: 'area-a' }), '["bed-a","area-a"]');
  assert.notEqual(
    areas.areaKey({ bedId: 'bed-a', areaId: 'area-a' }),
    areas.areaKey({ bedId: 'bed-b', areaId: 'area-a' }),
  );
  // A row that names no bed or no area still has a key, shared by the rows like it.
  assert.equal(areas.areaKey({}), areas.areaKey({ bedId: undefined, areaId: undefined }));
  assert.notEqual(areas.areaKey({ bedId: 'bed-a' }), areas.areaKey({}));
  // More than the scope may be handed in: a row, a link, a source.
  assert.equal(areas.areaKey({ bedId: 'bed-a', areaId: 'area-a', title: 'Sow' }), '["bed-a","area-a"]');
});
