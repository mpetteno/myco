/*
 * The advice for a mulch a plan lays: the rules of the crops of its areas, the planting each is
 * timed from, the days that suit them all, and what does not fit: a crop better without, layers
 * laid as the other form, a day before or after the days of a crop.
 * See docs/activities.md, "Advice on mulching".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { mulchRule } from '../../support/fixtures/care.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { mulchTiming, mulchWarnings, mulchWorkAdvice } = await loadModule(
  'src/domain/activities/mulchWork.ts',
  'mulch-work',
);

after(cleanupModules);

const rule = (id, values = {}) => mulchRule({ id, crop_id: snapshot.id, name: id, ...values });

// A second crop, of another family, in the other half of the bed.
const other = { ...snapshot, id: 'type-b', name: 'Type B', familyId: 'family-b' };
const half = (id, values = {}) => rows({ id, widthCm: 50, ...values });

const garden = (...areas) => ({
  id: 'garden',
  version: 4,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: areaPlan(...areas) }],
  seedbed: { links: [], manual: [] },
});

const twoCrops = garden(half('area-a'), half('area-b', { xCm: 50, crop: other }));

const material = (name, estimateMode) => ({ id: name, name, notes: '', version: 1, estimateMode });
const straw = { id: 'straw-layer', material: material('Straw', 'bulk') };
const fabric = { id: 'fabric-layer', material: material('Fabric', 'sheet') };
const clover = { id: 'clover-layer', material: material('Clover', undefined) };

const mulch = (areas, after = [straw], before = []) => ({
  type: 'mulch',
  bedId: bed.id,
  areaId: areas.length === 1 ? areas[0] : undefined,
  changes: areas.map((area) => ({ facet: 'mulch', bed: bed.id, area, before, after })),
});

const transplant = (areaId, date, crop = snapshot) => ({
  activity: { type: 'transplant', bedId: bed.id, areaId, seedbedLines: [{ crop }] },
  date,
});

const sowing = (areaId, date) => ({
  activity: {
    type: 'planting',
    bedId: bed.id,
    areaId,
    changes: [{ facet: 'crop', bed: bed.id, area: areaId, before: null, after: {} }],
  },
  date,
});

const context = (values = {}) => ({ garden: twoCrops, rules: [], outdoor: [], standing: [], ...values });

const strawRule = rule('straw', { start_days: 14, sowing_start_days: 30 });
const forOther = rule('other straw', { crop_id: other.id, start_days: 21, end_days: 40 });

// What the tests read of the advice for a crop.
const brief = ({ crop, areas, rules, planting, days, avoid, wanted }) => ({
  crop: crop.id,
  areas,
  rules: rules.map(({ id }) => id),
  planting,
  days,
  avoid,
  wanted,
});

test('only a mulch that lays a layer where a crop has a mulch rule is advised', () => {
  const rules = [strawRule];
  assert.equal(mulchWorkAdvice(transplant('area-a', '2026-05-03').activity, context({ rules })), undefined);
  // Taking the mulch away, or changing nothing of the layers.
  assert.equal(mulchWorkAdvice(mulch(['area-a'], [], [straw]), context({ rules })), undefined);
  assert.equal(mulchWorkAdvice(mulch(['area-a'], [straw], [straw]), context({ rules })), undefined);
  // An area whose crop has no rule, and bare ground.
  assert.equal(mulchWorkAdvice(mulch(['area-b']), context({ rules })), undefined);
  const bare = garden(unplanted());
  assert.equal(mulchWorkAdvice(mulch(['area-a']), context({ rules, garden: bare })), undefined);
});

test('the mulch of a crop is timed from its earliest planting in the plan, as a transplant or as a sowing', () => {
  const rules = [strawRule];
  const advice = (outdoor, standing = []) =>
    mulchWorkAdvice(mulch(['area-a']), context({ rules, outdoor, standing })).crops.map(brief);
  const base = { crop: 'type-a', areas: [1], rules: ['straw'], avoid: false, wanted: undefined };
  // Without a day for the planting there is no day for the mulch.
  assert.deepEqual(advice([transplant('area-a', '')]), [{ ...base, planting: undefined, days: undefined }]);
  // The turns of an area: the first one counts; the planting of another area does not.
  assert.deepEqual(
    advice([
      transplant('area-a', '2026-05-20'),
      transplant('area-a', '2026-05-03'),
      transplant('area-b', '2026-04-01'),
    ]),
    [
      {
        ...base,
        planting: { day: '2026-05-03', method: 'transplant' },
        days: { start: '2026-05-17', end: '9999-12-31' },
      },
    ],
  );
  assert.deepEqual(advice([sowing('area-a', '2026-05-03')])[0].days, { start: '2026-06-02', end: '9999-12-31' });

  // A crop the plan does not plant is timed from the day the recorded garden says.
  const stands = {
    bed: { id: bed.id },
    area: { id: 'area-a' },
    crop: snapshot,
    planted: '2026-04-10',
    method: 'transplant',
  };
  assert.deepEqual(advice([], [stands])[0].planting, { day: '2026-04-10', method: 'transplant' });
  assert.equal(advice([], [{ ...stands, area: { id: 'area-b' } }])[0].planting, undefined);
  // The plan's own planting comes first.
  assert.equal(advice([transplant('area-a', '2026-05-03')], [stands])[0].planting.day, '2026-05-03');
});

test('a mulch of several areas is advised for the days that suit all its crops, from the latest first day', () => {
  const rules = [strawRule, forOther];
  const outdoor = [transplant('area-a', '2026-05-03'), transplant('area-b', '2026-05-03', other)];
  const advice = mulchWorkAdvice(mulch(['area-a', 'area-b']), context({ rules, outdoor }));
  assert.deepEqual(
    advice.crops.map(({ crop, areas, days }) => [crop.id, areas, days]),
    [
      ['type-a', [1], { start: '2026-05-17', end: '9999-12-31' }],
      ['type-b', [2], { start: '2026-05-24', end: '2026-06-12' }],
    ],
  );
  assert.deepEqual(advice.days, { start: '2026-05-24', end: '2026-06-12' });

  // One crop in both areas, planted the same day, is said once.
  const same = garden(half('area-a'), half('area-b', { xCm: 50 }));
  const both = [transplant('area-a', '2026-05-03'), transplant('area-b', '2026-05-03')];
  const once = mulchWorkAdvice(mulch(['area-a', 'area-b']), context({ rules, garden: same, outdoor: both }));
  assert.deepEqual(
    once.crops.map(brief).map(({ areas }) => areas),
    [[1, 2]],
  );

  // A crop whose days end before another's begin: the day that is not too early for any.
  const late = [transplant('area-a', '2026-07-01'), transplant('area-b', '2026-05-03', other)];
  const apart = mulchWorkAdvice(mulch(['area-a', 'area-b']), context({ rules, outdoor: late }));
  assert.deepEqual(apart.days, { start: '2026-07-15', end: '2026-07-15' });
});

const sheetRule = rule('film', { mulch_form: 'sheet', mulch_advice: 'optional' });
const eitherRule = { ...strawRule, mulch_form: null };
const inMay = [transplant('area-a', '2026-05-03')];

// The advice for the crop of the first area, transplanted on 3 May, when these layers are laid on it.
const layerAdvice = (rules, layers, before) =>
  brief(mulchWorkAdvice(mulch(['area-a'], layers, before), context({ rules, outdoor: inMay })).crops[0]);

test('a layer is timed by the rule of its form: a sheet before the planting, straw after it', () => {
  const both = [strawRule, sheetRule];
  assert.deepEqual(layerAdvice(both, [straw]).days, { start: '2026-05-17', end: '9999-12-31' });
  assert.deepEqual(layerAdvice(both, [fabric]).days, { start: '2026-04-26', end: '2026-05-03' });
});

test('of the layers of an area, the one the work lays is the one that counts', () => {
  const both = [strawRule, sheetRule];
  // A layer added on those the area has.
  assert.deepEqual(layerAdvice(both, [fabric, straw], [fabric]).days.start, '2026-05-17');
  // A layer at a time: the one the work lays.
  const second = { ...mulch(['area-a'], [fabric, straw]), changes: undefined };
  second.changes = [{ ...mulch(['area-a'], [fabric, straw]).changes[0], layer: { number: 1, of: 2 } }];
  const laid = mulchWorkAdvice(second, context({ rules: both, outdoor: inMay })).crops[0];
  assert.deepEqual(laid.days, { start: '2026-04-26', end: '2026-05-03' });
});

test('a crop advised one form says that it wants it when the other is laid', () => {
  assert.deepEqual(
    [layerAdvice([sheetRule], [straw]).wanted, layerAdvice([sheetRule], [straw]).days],
    ['sheet', undefined],
  );
  assert.equal(layerAdvice([strawRule], [fabric]).wanted, 'loose');
});

test('a rule for either form fits any layer, as a living mulch fits any rule', () => {
  assert.equal(layerAdvice([eitherRule], [fabric]).wanted, undefined);
  assert.equal(layerAdvice([sheetRule], [clover]).wanted, undefined);
});

test('a rule for either form is timed as the layers are laid: a sheet before the planting, not after its days', () => {
  assert.deepEqual(layerAdvice([eitherRule], [fabric]).days, { start: '2026-04-26', end: '2026-05-03' });
  assert.deepEqual(layerAdvice([eitherRule], [straw]).days.start, '2026-05-17');
  assert.deepEqual(layerAdvice([eitherRule], [fabric, straw]).days.start, '2026-05-17');
  assert.deepEqual(layerAdvice([eitherRule], [clover]).days.start, '2026-05-17');
});

test('a crop that is better without a mulch says so, with no days for it', () => {
  const bare = rule('bare', { mulch_advice: 'avoid', mulch_form: null });
  assert.deepEqual(layerAdvice([bare], [straw]), {
    crop: 'type-a',
    areas: [1],
    rules: ['bare'],
    planting: { day: '2026-05-03', method: 'transplant' },
    days: undefined,
    avoid: true,
    wanted: undefined,
  });
});

const summer = [rule('summer', { start_days: 14, end_days: 45 })];

// What the plan says on `today` of the days of a mulch on the first area, transplanted on 3 May.
const timing = (today, rules = summer) => mulchTiming(mulch(['area-a']), context({ rules, outdoor: inMay }), today);

test('the plan suggests the first day of the advice, not before today', () => {
  assert.deepEqual(timing('2026-05-01').recommended, [{ start: '2026-05-17', end: '2026-06-16' }]);
  assert.equal(timing('2026-05-01').suggestedDay, '2026-05-17');
  assert.deepEqual(timing('2026-06-01').recommended, [{ start: '2026-06-01', end: '2026-06-17' }]);
  assert.equal(timing('2026-06-01').suggestedDay, '2026-06-01');
});

test('the plan suggests no day once the days of the advice are over, or while the planting has none', () => {
  assert.equal(timing('2026-06-18'), undefined);
  assert.equal(mulchTiming(mulch(['area-a']), context({ rules: summer }), '2026-05-01'), undefined);
});

test('a mulch that can be laid while the crop stands shows a month of days', () => {
  assert.deepEqual(timing('2026-05-01', [strawRule]).recommended, [{ start: '2026-05-17', end: '2026-06-16' }]);
});

test('a mulch is warned of for each crop it is early or late for, wants another form or is better without', () => {
  const rules = [strawRule, forOther];
  const outdoor = [transplant('area-a', '2026-05-03'), transplant('area-b', '2026-05-03', other)];
  const advice = mulchWorkAdvice(mulch(['area-a', 'area-b']), context({ rules, outdoor }));
  const warned = (day, asked = advice) =>
    mulchWarnings(asked, day).map(({ kind, crop, day: limit, wanted }) => [kind, crop.id, limit ?? wanted]);
  // Type A from May 17 on, Type B from May 24 to June 12.
  assert.deepEqual(warned('2026-05-03'), [
    ['early', 'type-a', '2026-05-17'],
    ['early', 'type-b', '2026-05-24'],
  ]);
  assert.deepEqual(warned('2026-05-20'), [['early', 'type-b', '2026-05-24']]);
  assert.deepEqual(warned('2026-05-24'), []);
  assert.deepEqual(warned('2026-06-12'), []);
  assert.deepEqual(warned('2026-06-13'), [['late', 'type-b', '2026-06-12']]);
  // Without a day, and without advice, there is nothing to say of the day.
  assert.deepEqual(warned(''), []);
  assert.deepEqual(mulchWarnings(undefined, '2026-05-03'), []);

  // The layers are warned of whatever the day.
  const bare = rule('bare', { mulch_advice: 'avoid', mulch_form: null });
  const film = rule('film', { crop_id: other.id, mulch_form: 'sheet' });
  const unfit = mulchWorkAdvice(mulch(['area-a', 'area-b']), context({ rules: [bare, film], outdoor }));
  assert.deepEqual(warned('', unfit), [
    ['avoid', 'type-a', undefined],
    ['form', 'type-b', 'sheet'],
  ]);
  // A sheet laid after the planting is late.
  const sheet = mulchWorkAdvice(mulch(['area-b'], [fabric]), context({ rules: [film], outdoor }));
  assert.deepEqual(warned('2026-05-04', sheet), [['late', 'type-b', '2026-05-03']]);
  assert.deepEqual(warned('2026-05-03', sheet), []);
});
