/*
 * The plans the plan model is characterised on: every kind of saved plan, with
 * each field at its limits and just past them. unit/layout/plan-corpus.test.mjs
 * records how the client validates and previews each one, and
 * database/layout-document/plan-corpus.test.mjs how the database judges it.
 * Those records must not change unnoticed.
 */

import { broadcast, mixture, unplanted } from '../fixtures/areas.mjs';
import { chips, straw } from '../fixtures/mulch.mjs';
import { component, patternArea, patternPlan } from '../fixtures/patterns.mjs';
import { bed, snapshot } from '../fixtures/planting.mjs';

const KINDS = ['single', 'alternating', 'in-row'];
const DIRECTIONS = ['length', 'width'];
const LARGEST = Number.MAX_SAFE_INTEGER;

const text = (value) => {
  if (typeof value === 'string') return value.length > 12 ? `${value.length} characters` : `"${value}"`;
  return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
};

const single = (values = {}) => patternArea('single', values);

const withCrop = (crop, values = {}) =>
  single({ pattern: { kind: 'single', crop: { ...snapshot, ...crop }, plantSpacingCm: 30 }, ...values });

const withPattern = (kind, pattern, values = {}) => {
  const area = patternArea(kind, values);
  return { ...area, pattern: { ...area.pattern, ...pattern } };
};

const prepared = (values = {}) => unplanted({ prepared: true, ...values });

const cropSowing = (values = {}) =>
  broadcast({ purpose: 'crop', sowing: { kind: 'crop', crop: { ...snapshot } }, ...values });

const layer = (id, values = {}) => ({ id, material: { ...straw }, ...values });

// Areas filling the bed in strips; only the first holds rows.
const strips = (count) =>
  Array.from({ length: count }, (_, index) =>
    index
      ? prepared({ id: `area-${index}`, yCm: 85 + index * 5, lengthCm: 5 })
      : single({ id: 'area-0', lengthCm: 90 }),
  );

export function planCorpus() {
  const cases = [];
  const names = new Set();
  const add = (name, plan, size = bed) => {
    if (names.has(name)) throw new Error(`Duplicate corpus case: ${name}`);
    names.add(name);
    cases.push({ name, bed: { widthCm: size.widthCm, lengthCm: size.lengthCm }, plan });
  };
  const each = (group, field, values, build) => {
    for (const value of values) add(`${group}/${field} ${text(value)}`, build(value));
  };

  // The plan itself.
  for (const [label, value] of [
    ['null', null],
    ['text', 'plan'],
    ['number', 6],
    ['list', []],
    ['empty object', {}],
  ])
    add(`plan/${label}`, value);
  add('plan/no areas', patternPlan());
  each('plan', 'version', [4, 5, 7, '6', undefined], (version) => ({ ...patternPlan(single()), version }));
  each('plan', 'own spacing', [true, undefined, 'false'], (respectAreaSpacing) => ({
    ...patternPlan(single()),
    respectAreaSpacing,
  }));
  add('plan/areas not a list', { version: 6, respectAreaSpacing: false, areas: {} });
  add('plan/area null', patternPlan(null));
  add('plan/area text', patternPlan('area'));
  add('plan/12 areas', patternPlan(...strips(12)));
  add('plan/13 areas', patternPlan(...strips(13)));
  for (const kind of KINDS) add(`plan/fixture ${kind}`, patternPlan(patternArea(kind)));

  // Fields every area has.
  each('area', 'id', ['', ' ', 'a'.repeat(128), 'a'.repeat(129), 7], (id) => patternPlan(single({ id })));
  add('area/id repeated', patternPlan(single({ widthCm: 50 }), single({ xCm: 50, widthCm: 50 })));
  each('area', 'name', ['Herbs', 'n'.repeat(100), 'n'.repeat(101), 7, undefined], (name) =>
    patternPlan(single({ name })),
  );
  each('area', 'purpose', ['green_manure', 'other', undefined], (purpose) => patternPlan(single({ purpose })));
  each('area', 'kind', ['other', undefined], (kind) => patternPlan(single({ kind })));
  for (const field of ['xCm', 'yCm', 'widthCm', 'lengthCm'])
    each('area', field, [-5, 0, 2, 2.5, 5, '10', Number.NaN, 1000], (value) =>
      patternPlan(single({ xCm: 5, yCm: 5, widthCm: 90, lengthCm: 190, [field]: value })),
    );
  add('area/past the right edge', patternPlan(single({ xCm: 5 })));
  add('area/past the bottom edge', patternPlan(single({ lengthCm: 205 })));
  add('area/inside a larger bed', patternPlan(single({ xCm: 35, yCm: 60 })), { widthCm: 300, lengthCm: 400 });
  add('area/overlapping', patternPlan(single({ widthCm: 55 }), single({ id: 'area-b', xCm: 50, widthCm: 50 })));
  add('area/touching', patternPlan(single({ widthCm: 50 }), single({ id: 'area-b', xCm: 50, widthCm: 50 })));
  add('area/rows over unplanted', patternPlan(prepared({ id: 'area-u' }), single()));

  // Distances to the border.
  for (const side of ['top', 'right', 'bottom', 'left'])
    each('clearance', side, [10, 15, 17, 40, 100, '20'], (value) =>
      patternPlan(single({ clearancesCm: { [side]: value } })),
    );
  each(
    'clearance',
    'value',
    [{}, [], null, 'wide', { front: 20 }, { top: 20, right: 20, bottom: 20, left: 20 }, { left: 50, right: 50 }],
    (clearancesCm) => patternPlan(single({ clearancesCm })),
  );
  for (const borderDistanceCm of [5, 35])
    each(`clearance`, `with a ${borderDistanceCm} cm crop border, left`, [0, 5, 30, 35], (left) =>
      patternPlan(withCrop({ borderDistanceCm }, { clearancesCm: { left } })),
    );
  for (const kind of ['alternating', 'in-row'])
    each('clearance', `${kind} left`, [10, 15, 30], (left) =>
      patternPlan(patternArea(kind, { clearancesCm: { left } })),
    );
  add('clearance/on a sown area', patternPlan(broadcast({ clearancesCm: { left: 20 } })));
  add('clearance/on an unplanted area', patternPlan(prepared({ clearancesCm: { left: 20 } })));
  add('clearance/undefined on a sown area', patternPlan(broadcast({ clearancesCm: undefined })));

  // Row settings.
  for (const kind of KINDS)
    each('rows', `${kind} maximum`, [0, 1, 2, 2.5, 5, 1000000, 1000001, '5', null, undefined], (maxPlants) =>
      patternPlan(patternArea(kind, { maxPlants })),
    );
  add('rows/maximum on a sown area', patternPlan(broadcast({ maxPlants: 5 })));
  each('rows', 'turns', [0, 1, 2, 2.5, 52, 53, '3', null, undefined], (turns) =>
    patternPlan(single({ succession: { turns } })),
  );
  each('rows', 'turn days', [0, 1, 14.5, 120, 121, '14', null, undefined], (intervalDays) =>
    patternPlan(single({ succession: { turns: 3, intervalDays } })),
  );
  each('rows', 'turns turned', [true, false, 'true', 1, null, undefined], (turned) =>
    patternPlan(single({ succession: { turns: 3, turned } })),
  );
  each('rows', 'turns as a whole', [null, 3, [], {}, { turns: 3, plants: 4 }], (succession) =>
    patternPlan(single({ succession })),
  );
  add('rows/turns on a sown area', patternPlan(broadcast({ succession: { turns: 3 } })));
  each('rows', 'direction', ['width', 'length', 'diagonal', undefined, null], (rowDirection) =>
    patternPlan(single({ rowDirection })),
  );
  for (const rowDirection of DIRECTIONS) {
    each(
      'rows',
      `${rowDirection} count`,
      [null, 0, -1, 1, 1.5, 2, 15, 16, 35, 36, 1000000, 1000001, '2', undefined],
      (n) => patternPlan(single({ rowDirection, rowCount: n })),
    );
    each(
      'rows',
      `${rowDirection} spacing`,
      [0, -5, 2.5, 5, 12.5, 40, 45, 70, 75, 500, Number.NaN, Infinity, LARGEST - 5, LARGEST - 4, '40', undefined],
      (rowSpacingCm) => patternPlan(single({ rowDirection, rowSpacingCm })),
    );
    each('rows', `${rowDirection} automatic count with spacing`, [5, 22, 40, 75, 500], (rowSpacingCm) =>
      patternPlan(single({ rowDirection, rowCount: null, rowSpacingCm })),
    );
  }

  // One crop.
  each(
    'single',
    'spacing',
    [0, -5, 5, 12.5, 30, 170, 175, 1000, Number.NaN, Infinity, LARGEST - 5, LARGEST - 4, '30', undefined],
    (plantSpacingCm) => patternPlan(withPattern('single', { plantSpacingCm })),
  );
  add('single/extra field', patternPlan(withPattern('single', { sequence: 'repeat' })));
  each('single', 'pattern', [null, undefined, 'single', []], (pattern) => patternPlan(single({ pattern })));
  each('single', 'pattern kind', ['sections', 'other', undefined, 1], (kind) =>
    patternPlan(withPattern('single', { kind })),
  );
  each('crop', 'value', [null, 'crop', 7, {}], (crop) => patternPlan(withPattern('single', { crop })));
  for (const field of ['id', 'name', 'familyId', 'familyName'])
    each('crop', field, ['', ' ', 'c'.repeat(128), 'c'.repeat(129), 7, undefined], (value) =>
      patternPlan(withCrop({ [field]: value })),
    );
  for (const field of ['typeVersion', 'familyVersion'])
    each('crop', field, [0, 1, 1.5, '1', undefined], (value) => patternPlan(withCrop({ [field]: value })));
  for (const field of ['plantSpacingCm', 'rowSpacingCm'])
    each('crop', `catalogue ${field}`, [null, 0, -1, 0.5, 10, 100, LARGEST, LARGEST + 2, '30', undefined], (value) =>
      patternPlan(withCrop({ [field]: value })),
    );
  each('crop', 'border distance', [0, 3, 5, 7.5, 10, 15, 35, 50, 55, -5, '15', null, undefined], (borderDistanceCm) =>
    patternPlan(withCrop({ borderDistanceCm })),
  );
  const cultivar = { cultivarId: 'cultivar-a', cultivarName: 'Cultivar A', cultivarVersion: 1 };
  add('crop/cultivar', patternPlan(withCrop(cultivar)));
  add('crop/cultivar id only', patternPlan(withCrop({ cultivarId: 'cultivar-a' })));
  add('crop/cultivar name only', patternPlan(withCrop({ cultivarName: 'Cultivar A' })));
  add('crop/cultivar version only', patternPlan(withCrop({ cultivarVersion: 1 })));
  each('crop', 'cultivar id', ['', ' ', 'c'.repeat(128), 'c'.repeat(129), 7], (cultivarId) =>
    patternPlan(withCrop({ ...cultivar, cultivarId })),
  );
  each('crop', 'cultivar name', ['', ' ', 'c'.repeat(100), 'c'.repeat(101), 7], (cultivarName) =>
    patternPlan(withCrop({ ...cultivar, cultivarName })),
  );
  each('crop', 'cultivar version', [0, 1.5, 2, '1'], (cultivarVersion) =>
    patternPlan(withCrop({ ...cultivar, cultivarVersion })),
  );

  // Several crops.
  const components = (count) =>
    'abcdefghi'
      .slice(0, count)
      .split('')
      .map((id) => component(id));
  for (const kind of ['alternating', 'in-row']) {
    each(kind, 'crops', [1, 2, 3, 8, 9], (count) =>
      patternPlan(withPattern(kind, { components: components(count) }, { rowCount: null, rowSpacingCm: 20 })),
    );
    each(kind, 'components', [null, undefined, 'components', {}, []], (value) =>
      patternPlan(withPattern(kind, { components: value })),
    );
    each(kind, 'entry', [null, 'entry', {}], (entry) =>
      patternPlan(withPattern(kind, { components: [component('a'), entry] })),
    );
    each(kind, 'entry id', ['', ' ', 'a', 'e'.repeat(128), 'e'.repeat(129), 7], (id) =>
      patternPlan(withPattern(kind, { components: [component('a'), component('b', { id })] })),
    );
    each(kind, 'entry spacing', [0, -5, 5, 12.5, 100, 500, Number.NaN, LARGEST - 5, LARGEST - 4, '30'], (spacing) =>
      patternPlan(withPattern(kind, { components: [component('a'), component('b', { plantSpacingCm: spacing })] })),
    );
    add(
      `${kind}/entry extra field`,
      patternPlan(withPattern(kind, { components: [component('a'), component('b', { lengthWeight: 1 })] })),
    );
    add(
      `${kind}/entry crop invalid`,
      patternPlan(
        withPattern(kind, { components: [component('a'), component('b', { crop: { ...snapshot, id: '' } })] }),
      ),
    );
    add(
      `${kind}/same crop twice`,
      patternPlan(withPattern(kind, { components: [component('a'), component('b', { crop: component('a').crop })] })),
    );
    add(
      `${kind}/crop repeated among three`,
      patternPlan(
        withPattern(kind, {
          components: [component('a'), component('b'), component('c', { crop: component('a').crop })],
        }),
      ),
    );
    add(
      `${kind}/same type, two cultivars`,
      patternPlan(
        withPattern(kind, {
          components: [
            component('a', { crop: { ...snapshot, ...cultivar } }),
            component('b', { crop: { ...snapshot, ...cultivar, cultivarId: 'cultivar-b', cultivarName: 'B' } }),
          ],
        }),
      ),
    );
    add(
      `${kind}/crops with different border distances`,
      patternPlan(
        withPattern(kind, {
          components: [
            component('a', { crop: { ...component('a').crop, borderDistanceCm: 5 } }),
            component('b', { crop: { ...component('b').crop, borderDistanceCm: 30 } }),
          ],
        }),
      ),
    );
    add(
      `${kind}/crops without catalogue spacing`,
      patternPlan(
        withPattern(kind, {
          components: [
            component('a', { crop: { ...component('a').crop, plantSpacingCm: null, rowSpacingCm: null } }),
            component('b'),
          ],
        }),
      ),
    );
    add(`${kind}/extra field`, patternPlan(withPattern(kind, { plantSpacingCm: 30 })));
    each(kind, 'row count', [null, 1, 2, 3, 15, 16], (rowCount) => patternPlan(patternArea(kind, { rowCount })));
    each(kind, 'narrow area, width', [30, 35, 40, 50], (widthCm) =>
      patternPlan(patternArea(kind, { widthCm, rowCount: null })),
    );
    each(kind, 'short area, length', [30, 35, 50, 70], (lengthCm) =>
      patternPlan(patternArea(kind, { lengthCm, rowCount: null })),
    );
  }
  each('in-row', 'sequence', ['repeat', 'shifted', 'mirrored', 'other', undefined, 1], (sequence) =>
    patternPlan(withPattern('in-row', { sequence, components: components(3) }, { rowCount: 4, rowSpacingCm: 20 })),
  );
  add('alternating/sequence given', patternPlan(withPattern('alternating', { sequence: 'repeat' })));
  add('pattern/on a sown area', patternPlan(broadcast({ pattern: patternArea('single').pattern })));
  add('pattern/on an unplanted area', patternPlan(prepared({ pattern: patternArea('single').pattern })));

  // Positions already planted.
  for (const kind of KINDS) {
    each(
      'planted',
      `${kind} positions`,
      [
        [],
        ['0:0:0'],
        ['0:0:0', '0:0:1', '1:0:0'],
        ['1:1:0'],
        ['9:0:0'],
        ['0:7:0'],
        ['0:8:0'],
        ['0:0:0', '0:0:0'],
        ['first'],
        [7],
        '0:0:0',
        null,
      ],
      (positions) => patternPlan(patternArea(kind, { occupiedPlantPositions: positions })),
    );
    add(
      `planted/${kind} 20001 positions`,
      patternPlan(
        patternArea(kind, { occupiedPlantPositions: Array.from({ length: 20001 }, (_, index) => `${index}:0:0`) }),
      ),
    );
  }
  add(
    'planted/nothing planted beside a planted area',
    patternPlan(
      single({ widthCm: 50, occupiedPlantPositions: [] }),
      single({ id: 'area-b', xCm: 50, widthCm: 50, occupiedPlantPositions: ['0:0:0'] }),
    ),
  );
  add(
    'planted/nothing planted in every area',
    patternPlan(
      single({ widthCm: 50, occupiedPlantPositions: [] }),
      single({ id: 'area-b', xCm: 50, widthCm: 50, occupiedPlantPositions: [] }),
    ),
  );

  // Sown areas.
  add('sown/green manure mixture', patternPlan(broadcast()));
  add('sown/crop', patternPlan(cropSowing()));
  add(
    'sown/crop with cultivar',
    patternPlan(cropSowing({ sowing: { kind: 'crop', crop: { ...snapshot, ...cultivar } } })),
  );
  add('sown/crop without id', patternPlan(cropSowing({ sowing: { kind: 'crop', crop: { ...snapshot, id: '' } } })));
  add(
    'sown/crop with invalid versions',
    patternPlan(cropSowing({ sowing: { kind: 'crop', crop: { ...snapshot, typeVersion: 0 } } })),
  );
  add('sown/crop for green manure', patternPlan(cropSowing({ purpose: 'green_manure' })));
  add('sown/mixture for harvest', patternPlan(broadcast({ purpose: 'crop' })));
  each('sown', 'sowing', [null, undefined, 'mixture', {}, { kind: 'other' }], (sowing) =>
    patternPlan(cropSowing({ sowing })),
  );
  each('sown', 'density', [0, -1, 0.01, 12.5, 1000000, 1000001, Number.NaN, Infinity, '12', undefined], (density) =>
    patternPlan(broadcast({ density })),
  );
  each('sown', 'density unit', ['kg', 'g_m2', undefined], (densityUnit) => patternPlan(broadcast({ densityUnit })));
  const mixed = (values) => broadcast({ sowing: { kind: 'mixture', mixture: { ...mixture(), ...values } } });
  each('mixture', 'value', [null, 'mix', {}], (value) =>
    patternPlan(broadcast({ sowing: { kind: 'mixture', mixture: value } })),
  );
  each('mixture', 'id', ['', ' ', 'm'.repeat(128), 'm'.repeat(129), 7], (id) => patternPlan(mixed({ id })));
  each('mixture', 'name', ['', ' ', 'm'.repeat(100), 'm'.repeat(101), 7], (name) => patternPlan(mixed({ name })));
  each('mixture', 'notes', ['', 'n'.repeat(2000), 'n'.repeat(2001), 7], (notes) => patternPlan(mixed({ notes })));
  each('mixture', 'version', [0, 1.5, 2, '1'], (version) => patternPlan(mixed({ version })));
  const parts = (count) =>
    Array.from({ length: count }, (_, index) => ({
      crop: { ...snapshot, id: `type-${index}`, name: `Type ${index}` },
      percentage: 100 / count,
    }));
  each('mixture', 'component count', [0, 1, 4, 50, 51], (count) => patternPlan(mixed({ components: parts(count) })));
  each('mixture', 'components', [null, 'parts', {}], (components) => patternPlan(mixed({ components })));
  each(
    'mixture',
    'shares',
    [
      [60, 40],
      [60, 39],
      [60, 41],
      [100, 0],
      [100.5, -0.5],
      [0.0000001, 99.9999999],
      ['60', 40],
    ],
    (shares) =>
      patternPlan(
        mixed({ components: mixture().components.map((part, index) => ({ ...part, percentage: shares[index] })) }),
      ),
  );
  add('mixture/component repeated', patternPlan(mixed({ components: [parts(2)[0], { ...parts(2)[0] }] })));
  add('mixture/component null', patternPlan(mixed({ components: [null, parts(2)[1]] })));
  add(
    'mixture/component crop invalid',
    patternPlan(mixed({ components: [{ crop: { ...snapshot, name: '' }, percentage: 50 }, parts(2)[1]] })),
  );

  // Areas left without a planting.
  each('unplanted', 'prepared', [true, false, undefined, 'yes'], (value) =>
    patternPlan(unplanted({ prepared: value })),
  );
  add('unplanted/green manure', patternPlan(prepared({ purpose: 'green_manure' })));

  // Mulch on an area.
  each('mulch', 'layers', [null, undefined, 'straw', {}], (mulch) => patternPlan(single({ mulch })));
  each('mulch', 'layer count', [1, 2, 8, 9], (count) =>
    patternPlan(single({ mulch: Array.from({ length: count }, (_, index) => layer(`layer-${index}`)) })),
  );
  add('mulch/layer id repeated in one area', patternPlan(single({ mulch: [layer('layer-a'), layer('layer-a')] })));
  add(
    'mulch/layer id repeated across areas',
    patternPlan(
      single({ widthCm: 50, mulch: [layer('layer-a')] }),
      prepared({ id: 'area-b', xCm: 50, widthCm: 50, mulch: [layer('layer-a')] }),
    ),
  );
  each('mulch', 'layer id', ['', ' ', 'l'.repeat(128), 'l'.repeat(129), 7], (id) =>
    patternPlan(single({ mulch: [layer(id)] })),
  );
  add('mulch/layer null', patternPlan(single({ mulch: [null] })));
  add('mulch/material missing', patternPlan(single({ mulch: [{ id: 'layer-a' }] })));
  add(
    'mulch/material without name',
    patternPlan(single({ mulch: [layer('layer-a', { material: { ...chips, name: '' } })] })),
  );
  add(
    'mulch/material version 0',
    patternPlan(single({ mulch: [layer('layer-a', { material: { ...chips, version: 0 } })] })),
  );
  add(
    'mulch/bulk material with depth',
    patternPlan(
      single({
        mulch: [layer('layer-a', { material: { ...chips, estimateMode: 'bulk', defaultDepthCm: 5 }, depthCm: 8 })],
      }),
    ),
  );
  add('mulch/depth without an estimate', patternPlan(single({ mulch: [layer('layer-a', { depthCm: 8 })] })));
  add('mulch/weight without an estimate', patternPlan(single({ mulch: [layer('layer-a', { weightPerUnit: 2 })] })));
  add(
    'mulch/cultivar without crop',
    patternPlan(single({ mulch: [layer('layer-a', { material: { ...straw, cultivarId: 'cultivar-a' } })] })),
  );
  const bulk = { ...chips, estimateMode: 'bulk', defaultDepthCm: 5 };
  const sheet = { ...chips, estimateMode: 'sheet' };
  each('mulch', 'depth on a bulk material', [0, -1, 0.5, 8, Number.NaN, '8'], (depthCm) =>
    patternPlan(single({ mulch: [layer('layer-a', { material: bulk, depthCm })] })),
  );
  each('mulch', 'weight on a bulk material', [0, -1, 2, Number.NaN], (weightPerUnit) =>
    patternPlan(single({ mulch: [layer('layer-a', { material: bulk, weightPerUnit })] })),
  );
  add('mulch/sheet material', patternPlan(single({ mulch: [layer('layer-a', { material: sheet })] })));
  add(
    'mulch/sheet material with depth',
    patternPlan(single({ mulch: [layer('layer-a', { material: sheet, depthCm: 8 })] })),
  );
  add(
    'mulch/sheet material with weight',
    patternPlan(single({ mulch: [layer('layer-a', { material: sheet, weightPerUnit: 2 })] })),
  );
  add(
    'mulch/sheet material with a default depth',
    patternPlan(single({ mulch: [layer('layer-a', { material: { ...sheet, defaultDepthCm: 5 } })] })),
  );
  add(
    'mulch/unknown estimate mode',
    patternPlan(single({ mulch: [layer('layer-a', { material: { ...chips, estimateMode: 'other' } })] })),
  );
  const living = { ...straw, cropId: 'type-a' };
  add('mulch/living material', patternPlan(single({ mulch: [layer('layer-a', { material: living })] })));
  add(
    'mulch/living material with depth',
    patternPlan(single({ mulch: [layer('layer-a', { material: living, depthCm: 8 })] })),
  );
  add(
    'mulch/living material with weight',
    patternPlan(single({ mulch: [layer('layer-a', { material: living, weightPerUnit: 2 })] })),
  );
  add('mulch/on an area past the edge', patternPlan(single({ xCm: 5, mulch: [layer('layer-a')] })));
  add('mulch/on a sown area', patternPlan(broadcast({ mulch: [layer('layer-a'), layer('layer-b')] })));
  add('mulch/on an unplanted area', patternPlan(prepared({ mulch: [layer('layer-a')] })));
  add(
    'mulch/on an unnamed area in the middle',
    patternPlan(single({ xCm: 20, yCm: 20, widthCm: 60, lengthCm: 60, name: ' ', mulch: [layer('layer-a')] })),
  );

  // Several areas in one bed.
  const garden = { widthCm: 300, lengthCm: 400 };
  add(
    'mix/rows, sown and unplanted side by side',
    patternPlan(
      single({ widthCm: 100, lengthCm: 400 }),
      broadcast({ id: 'area-b', xCm: 100, widthCm: 100, lengthCm: 400 }),
      prepared({ id: 'area-c', xCm: 200, widthCm: 100, lengthCm: 400 }),
    ),
    garden,
  );
  add(
    'mix/every pattern in both directions',
    patternPlan(
      ...KINDS.flatMap((kind, column) =>
        DIRECTIONS.map((rowDirection, row) =>
          patternArea(kind, {
            id: `area-${kind}-${rowDirection}`,
            xCm: column * 100,
            yCm: row * 200,
            rowDirection,
            rowCount: null,
          }),
        ),
      ),
    ),
    garden,
  );
  add(
    'mix/valid rows beside an invalid sown area',
    patternPlan(single({ widthCm: 50 }), broadcast({ id: 'area-b', xCm: 50, widthCm: 50, density: 0 })),
  );
  add(
    'mix/valid rows beside rows that do not fit',
    patternPlan(single({ widthCm: 50 }), single({ id: 'area-b', xCm: 50, widthCm: 50, rowCount: 9 })),
  );
  add(
    'mix/rows overlapping a sown area',
    patternPlan(single({ widthCm: 60 }), broadcast({ id: 'area-b', xCm: 50, widthCm: 50 })),
  );
  add(
    'mix/sown and unplanted only',
    patternPlan(broadcast({ widthCm: 50 }), prepared({ id: 'area-b', xCm: 50, widthCm: 50 })),
  );
  add(
    'mix/rows with a gap between them',
    patternPlan(single({ widthCm: 40 }), patternArea('in-row', { id: 'area-b', xCm: 55, widthCm: 45 })),
  );

  // How many plants fit.
  const dense = (values) =>
    withPattern('single', { plantSpacingCm: 5 }, { rowCount: null, rowSpacingCm: 5, ...values });
  for (const side of [700, 800, 5030])
    add(`capacity/one crop every 5 cm in ${side} × ${side}`, patternPlan(dense({ widthCm: side, lengthCm: side })), {
      widthCm: side,
      lengthCm: side,
    });
  add(
    'capacity/two areas that together hold too many',
    patternPlan(
      dense({ widthCm: 3600, lengthCm: 3600 }),
      dense({ id: 'area-b', xCm: 3600, widthCm: 3600, lengthCm: 3600 }),
    ),
    { widthCm: 7200, lengthCm: 3600 },
  );
  for (const kind of KINDS) {
    add(
      `capacity/${kind} with more than 1000000 rows`,
      patternPlan(patternArea(kind, { widthCm: 5000100, lengthCm: 35, rowCount: null, rowSpacingCm: 5 })),
      { widthCm: 5000100, lengthCm: 35 },
    );
    add(
      `capacity/${kind} with 20000 rows`,
      patternPlan(patternArea(kind, { widthCm: 100025, lengthCm: 35, rowCount: 20000, rowSpacingCm: 5 })),
      { widthCm: 100025, lengthCm: 35 },
    );
    for (const side of [5, 25, 30, 35])
      for (const rowCount of [null, 1])
        add(
          `capacity/${kind} in ${side} × ${side} with ${rowCount ?? 'automatic'} rows`,
          patternPlan(patternArea(kind, { widthCm: side, lengthCm: side, rowCount })),
          { widthCm: side, lengthCm: side },
        );
  }

  // Layout across sizes, directions, row counts and clearances.
  for (const kind of KINDS)
    for (const rowDirection of DIRECTIONS)
      for (const rowCount of [null, 1, 2, 3, 8])
        for (const widthCm of [25, 65, 100, 155])
          for (const lengthCm of [30, 105, 200])
            for (const clearancesCm of [undefined, { left: 20, bottom: 25 }])
              add(
                `layout/${kind} ${rowDirection} ${rowCount ?? 'automatic'} rows ${widthCm} × ${lengthCm}${clearancesCm ? ' with clearances' : ''}`,
                patternPlan(patternArea(kind, { rowDirection, rowCount, widthCm, lengthCm, clearancesCm })),
                { widthCm, lengthCm },
              );
  for (const rowDirection of DIRECTIONS)
    for (const rowCount of [null, 3])
      for (const plantSpacingCm of [5, 12.5, 30, 45])
        for (const rowSpacingCm of [5, 22, 40, 60])
          add(
            `layout/single ${rowDirection} ${rowCount ?? 'automatic'} rows, plants ${plantSpacingCm} cm, rows ${rowSpacingCm} cm`,
            patternPlan(withPattern('single', { plantSpacingCm }, { rowDirection, rowCount, rowSpacingCm })),
          );
  for (const kind of KINDS)
    for (const rowDirection of DIRECTIONS) {
      for (const borderDistanceCm of [5, 25, 50]) {
        const bordered = (crop) => ({ ...crop, borderDistanceCm });
        const area = patternArea(kind, { rowDirection, rowCount: null });
        add(
          `layout/${kind} ${rowDirection} with a ${borderDistanceCm} cm crop minimum`,
          patternPlan({
            ...area,
            pattern:
              kind === 'single'
                ? { ...area.pattern, crop: bordered(area.pattern.crop) }
                : {
                    ...area.pattern,
                    components: area.pattern.components.map((entry) => ({ ...entry, crop: bordered(entry.crop) })),
                  },
          }),
        );
      }
      add(
        `layout/${kind} ${rowDirection} away from the bed corner`,
        patternPlan(patternArea(kind, { rowDirection, rowCount: 3, rowSpacingCm: 25, xCm: 15, yCm: 35, widthCm: 120 })),
        garden,
      );
    }
  return cases;
}
