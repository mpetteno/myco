/*
 * The care to do in a garden: the crops that stand in its areas, the rules each follows, and the
 * rows they make, with care planned, done, skipped or not followed taken into account.
 * See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, broadcast, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { careRule } from '../../support/fixtures/care.mjs';
import { patternArea } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { careAdvice, careNotFollowed, careRows, notFollowedMarks, plantingWayOf, skippedMarks, standingCrops } =
  await loadModule('tests/support/modules/care.ts', 'care-due');

after(cleanupModules);

const today = '2026-06-10';

const rule = (id, owner, values = {}) => careRule({ id, name: id, ...owner, ...values });

const ofFamily = { family_id: snapshot.familyId };
const ofCrop = { crop_id: snapshot.id };

// A quarter of the bed, one row of three plants.
const quarter = (id, values = {}) => rows({ id, widthCm: 50, lengthCm: 100, rowCount: 1, ...values });
const allSpent = { '0:0:0': 'dead', '0:0:1': 'finished', '0:0:2': 'dead' };
const garden = (...areas) => [{ ...bed, areaPlan: areaPlan(...areas) }];

const planting = (completedDate, areaId = 'area-a', cropKey = snapshot.id, bedId = bed.id) => ({
  id: `planting-${bedId}-${areaId}-${completedDate}`,
  activityType: 'transplant',
  status: 'completed',
  bedId,
  plannedDate: completedDate,
  completedDate,
  planted: [{ bedId, areaId, cropKey }],
});

const care = (id, link, values = {}) => ({
  id,
  activityType: 'care',
  status: 'planned',
  bedId: bed.id,
  plannedDate: today,
  care: { cropIds: [snapshot.id], areaIds: ['area-a'], ...link },
  ...values,
});

const done = (id, link, completedDate, values = {}) =>
  care(id, link, { status: 'completed', plannedDate: completedDate, completedDate, ...values });

const skipped = (id, values = {}) => ({
  id,
  gardenId: 'garden',
  kind: 'skipped',
  ruleId: 'hoe',
  cropId: snapshot.id,
  bedId: bed.id,
  areaIds: ['area-a'],
  day: today,
  ...values,
});

const notFollowed = (id, ruleId, cropId) => ({ id, gardenId: 'garden', kind: 'not_followed', ruleId, cropId });

const source = (values) => ({ today, beds: garden(rows()), rules: [], activities: [], marks: [], ...values });

// What the tests read of a row.
const brief = ({ rule: { id }, ruleId, crops, beds, state, date }) => ({
  rule: id,
  ruleId,
  crops: crops.map((crop) => crop.id),
  beds: beds.map((entry) => [entry.id, entry.areas.map((area) => area.id)]),
  state,
  date,
});

// A rule in its season all year round, so that a crop without a planting day follows it.
const allYear = { start_month: 1, end_month: 12 };
const hoe = rule('hoe', ofCrop, { ...allYear, repeat_days: 14 });

test('care is asked for the crops that live in an area: not for bare ground, green manure or spent plants', () => {
  const beds = [
    {
      ...bed,
      areaPlan: areaPlan(
        quarter('living'),
        quarter('spent', { xCm: 50, spentPlantPositions: allSpent }),
        unplanted({ id: 'bare', yCm: 100, widthCm: 50, lengthCm: 100 }),
        broadcast({ id: 'manure', xCm: 50, yCm: 100, widthCm: 50, lengthCm: 100 }),
      ),
    },
    {
      ...bed,
      id: 'bed-b',
      name: 'Sown bed',
      areaPlan: areaPlan(broadcast({ id: 'sown', purpose: 'crop', sowing: { kind: 'crop', crop: { ...snapshot } } })),
    },
  ];
  assert.deepEqual(
    standingCrops(beds, []).map(({ bed: { id, name }, area, crop, planted }) => [id, name, area, crop.id, planted]),
    [
      ['bed-a', 'Kitchen bed', { id: 'living', name: '', number: 1 }, 'type-a', undefined],
      ['bed-b', 'Sown bed', { id: 'sown', name: '', number: 1 }, 'type-a', undefined],
    ],
  );
  assert.deepEqual(careRows(source({ beds, rules: [hoe] })).map(brief), [
    {
      rule: 'hoe',
      ruleId: 'hoe',
      crops: ['type-a'],
      beds: [
        ['bed-a', ['living']],
        ['bed-b', ['sown']],
      ],
      state: 'due',
      date: '2026-01-01',
    },
  ]);
});

// Two cultivars of the crop of the fixtures in the second area of the bed, after bare ground.
function twoCultivars() {
  const mixed = patternArea('alternating', { yCm: 100, lengthCm: 100 });
  mixed.pattern.components[0].crop = { ...snapshot, cultivarId: 'early', cultivarName: 'Early', cultivarVersion: 1 };
  mixed.pattern.components[1].crop = { ...snapshot, cultivarId: 'late', cultivarName: 'Late', cultivarVersion: 1 };
  return {
    beds: garden(unplanted({ id: 'bare', lengthCm: 100 }), mixed),
    area: { id: 'area-a', name: '', number: 2 },
  };
}

test('an area is numbered by its place in its bed, and two cultivars of a crop stand there each on its own', () => {
  const { beds, area } = twoCultivars();
  assert.deepEqual(
    standingCrops(beds, []).map((standing) => [standing.area, standing.crop.cultivarId]),
    [
      [area, 'early'],
      [area, 'late'],
    ],
  );
});

test('a rule of a crop is one row for two cultivars of it in an area, which names the crop and the area once', () => {
  const { beds, area } = twoCultivars();
  const [row, ...none] = careRows(source({ beds, rules: [hoe] }));
  assert.deepEqual(none, []);
  assert.deepEqual([row.crops.map(({ id }) => id), row.beds.map(({ areas }) => areas)], [['type-a'], [[area]]]);
});

test('advice and care of the planting day are not in the list, and care by days needs a planting day', () => {
  const rules = [
    rule('advice', ofCrop),
    rule('at-planting', ofCrop, { start_days: 0 }),
    rule('tie', ofCrop, { start_days: 30 }),
  ];
  assert.deepEqual(careRows(source({ rules })), []);
  const [row, ...others] = careRows(source({ rules, activities: [planting('2026-05-20')] }));
  assert.deepEqual(others, []);
  assert.deepEqual(brief(row), {
    rule: 'tie',
    ruleId: 'tie',
    crops: ['type-a'],
    beds: [['bed-a', ['area-a']]],
    state: 'upcoming',
    date: '2026-06-19',
  });
});

test('the planting day is the last one done for the cultivar, else for its crop', () => {
  const early = { ...snapshot, cultivarId: 'early', cultivarName: 'Early', cultivarVersion: 1 };
  const late = { ...snapshot, cultivarId: 'late', cultivarName: 'Late', cultivarVersion: 1 };
  const beds = garden(quarter('a', { crop: early }), quarter('b', { xCm: 50, crop: late }));
  const activities = [
    planting('2026-04-01', 'a', 'type-a:early'),
    planting('2026-04-20', 'a', 'type-a:early'),
    // Another cultivar planted later in the same area does not move the first one's day.
    planting('2026-05-05', 'a', 'type-a:other'),
    // The crop without its cultivar counts for whatever cultivar stands there.
    planting('2026-05-10', 'b', 'type-a'),
    // A planting still to do, and one in another bed, say nothing.
    { ...planting('2026-06-01', 'b', 'type-a:late'), status: 'planned', completedDate: undefined },
    planting('2026-06-02', 'b', 'type-a:late', 'bed-b'),
  ];
  assert.deepEqual(
    standingCrops(beds, activities).map(({ area, planted }) => [area.id, planted]),
    [
      ['a', '2026-04-20'],
      ['b', '2026-05-10'],
    ],
  );
});

test('a transplant puts its crops in as plants', () => {
  assert.equal(plantingWayOf('transplant'), 'transplant');
});

for (const type of ['planting', 'other'])
  test(`work of the ${type} type that plants a crop sows it where it grows`, () => {
    assert.equal(plantingWayOf(type), 'direct_sowing');
  });

// Two crops of the family of the fixtures in one area, and a rule of that family.
const familyBeds = garden(patternArea());
const familyRule = rule('weed', ofFamily, { ...allYear, repeat_days: 14 });
const ownRule = rule('weed-a', { crop_id: 'crop-a' }, { replaces_id: 'weed', ...allYear, repeat_days: 7 });

test('a rule of the family is one row for all its crops', () => {
  const [shared, ...none] = careRows(source({ beds: familyBeds, rules: [familyRule] }));
  assert.deepEqual(none, []);
  assert.deepEqual(brief(shared), {
    rule: 'weed',
    ruleId: 'weed',
    crops: ['crop-a', 'crop-b'],
    beds: [['bed-a', ['area-a']]],
    state: 'due',
    date: '2026-01-01',
  });
});

test('a crop with its own version of a rule of the family has its own row', () => {
  assert.deepEqual(
    careRows(source({ beds: familyBeds, rules: [familyRule, ownRule] })).map(({ rule: { id }, ruleId, crops }) => [
      id,
      ruleId,
      crops.map((crop) => crop.id),
    ]),
    [
      ['weed', 'weed', ['crop-b']],
      ['weed-a', 'weed', ['crop-a']],
    ],
  );
});

test('a rule of the family switched off for one crop is asked of the other alone', () => {
  const off = { ...ownRule, applies: false };
  assert.deepEqual(
    careRows(source({ beds: familyBeds, rules: [familyRule, off] })).map(({ rule: { id }, crops }) => [
      id,
      crops.map(({ id }) => id),
    ]),
    [['weed', ['crop-b']]],
  );
});

test('a care the garden does not follow for a crop is left out and listed apart', () => {
  const beds = garden(patternArea());
  const family = rule('weed', ofFamily, { ...allYear, repeat_days: 14 });
  const own = rule('weed-a', { crop_id: 'crop-a' }, { replaces_id: 'weed', ...allYear, repeat_days: 7 });
  const feed = rule('feed', ofFamily, { kind: 'feeding', ...allYear, repeat_days: 30 });
  const marks = [
    // The mark names the rule as first written, whatever version the crop follows.
    notFollowed('mark-1', 'weed', 'crop-a'),
    notFollowed('mark-2', 'feed', 'crop-a'),
    notFollowed('mark-3', 'feed', 'crop-b'),
    notFollowed('mark-4', 'gone', 'crop-a'),
    skipped('mark-5'),
  ];
  const rules = [family, own, feed];
  assert.deepEqual(
    careRows(source({ beds, rules, marks })).map(({ rule: { id }, crops }) => [id, crops.map((crop) => crop.id)]),
    [['weed', ['crop-b']]],
  );
  // Feeding comes before work on the plant, as the catalogue lists the kinds.
  assert.deepEqual(careNotFollowed(rules, marks), [
    { rule: feed, cropIds: ['crop-a', 'crop-b'], markIds: ['mark-2', 'mark-3'] },
    { rule: family, cropIds: ['crop-a'], markIds: ['mark-1'] },
  ]);
});

test('care done or skipped counts from its day, for its rule, crop, bed and area alone', () => {
  const beds = garden(quarter('a'), quarter('b', { xCm: 50 }));
  const dates = (values) => careRows(source({ beds, rules: [hoe], ...values })).map(brief);
  const row = (areas, state, date) => ({
    rule: 'hoe',
    ruleId: 'hoe',
    crops: ['type-a'],
    beds: [['bed-a', areas]],
    state,
    date,
  });
  assert.deepEqual(dates({}), [row(['a', 'b'], 'due', '2026-01-01')]);

  // Done in one area ten days ago: that area comes in four days, the other is still due.
  const activities = [done('care-1', { ruleId: 'hoe', areaIds: ['a'] }, '2026-05-31')];
  assert.deepEqual(dates({ activities }), [row(['b'], 'due', '2026-01-01'), row(['a'], 'upcoming', '2026-06-14')]);

  // Skipped today in the other: it comes back one interval later.
  const marks = [skipped('mark-1', { areaIds: ['b'] })];
  assert.deepEqual(dates({ activities, marks }), [
    row(['a'], 'upcoming', '2026-06-14'),
    row(['b'], 'upcoming', '2026-06-24'),
  ]);

  // Care of another rule, crop, bed or area does not count; neither does care still to do elsewhere.
  const others = [
    done('care-2', { ruleId: 'other', areaIds: ['a', 'b'] }, today),
    done('care-3', { ruleId: 'hoe', areaIds: ['a', 'b'], cropIds: ['type-b'] }, today),
    done('care-4', { ruleId: 'hoe', areaIds: ['a', 'b'] }, today, { bedId: 'bed-b' }),
    done('care-5', { ruleId: 'hoe', areaIds: ['c'] }, today),
    { ...done('care-6', { ruleId: 'hoe', areaIds: ['a', 'b'] }, today), care: undefined },
  ];
  assert.deepEqual(dates({ activities: others }), [row(['a', 'b'], 'due', '2026-01-01')]);
});

test('care dealt with before the crop was planted again does not count for the new planting', () => {
  const tie = rule('tie', ofCrop, { start_days: 10 });
  const before = done('care-1', { ruleId: 'tie' }, '2026-04-15');
  const rowsOf = (activities) => careRows(source({ rules: [tie], activities })).map(({ state, date }) => [state, date]);
  assert.deepEqual(rowsOf([planting('2026-04-01'), before]), []);
  assert.deepEqual(rowsOf([planting('2026-04-01'), before, planting('2026-06-05')]), [['upcoming', '2026-06-15']]);
});

test('care an activity plans is a row for its day, with the activity of each bed', () => {
  const beds = [
    { ...bed, areaPlan: areaPlan(quarter('a'), quarter('b', { xCm: 50 })) },
    { ...bed, id: 'bed-b', name: 'Second bed', areaPlan: areaPlan(quarter('c')) },
  ];
  const activities = [
    care('care-1', { ruleId: 'hoe', areaIds: ['a'] }, { plannedDate: '2026-06-12' }),
    care('care-2', { ruleId: 'hoe', areaIds: ['c'] }, { plannedDate: '2026-06-12', bedId: 'bed-b' }),
    care('care-3', { ruleId: 'hoe', areaIds: ['b'] }, { plannedDate: '2026-06-20' }),
  ];
  const [first, second, ...none] = careRows(source({ beds, rules: [hoe], activities }));
  assert.deepEqual(none, []);
  assert.deepEqual(
    [first.state, first.date, first.beds],
    [
      'planned',
      '2026-06-12',
      [
        {
          id: 'bed-a',
          name: 'Kitchen bed',
          areas: [{ id: 'a', name: '', number: 1 }],
          cropIds: ['type-a'],
          activityIds: ['care-1'],
        },
        {
          id: 'bed-b',
          name: 'Second bed',
          areas: [{ id: 'c', name: '', number: 1 }],
          cropIds: ['type-a'],
          activityIds: ['care-2'],
        },
      ],
    ],
  );
  assert.deepEqual(
    [second.state, second.date, second.beds.map((entry) => entry.activityIds)],
    ['planned', '2026-06-20', [['care-3']]],
  );
  assert.notEqual(first.key, second.key);

  // What no activity plans stays due, in a row of its own that comes first.
  const [due, planned] = careRows(source({ beds, rules: [hoe], activities: activities.slice(0, 1) }));
  assert.deepEqual(
    [due.state, due.beds.map((entry) => [entry.id, entry.areas.map(({ id }) => id), entry.activityIds])],
    [
      'due',
      [
        ['bed-a', ['b'], []],
        ['bed-b', ['c'], []],
      ],
    ],
  );
  assert.deepEqual([planned.state, planned.beds.map(({ id }) => id)], ['planned', ['bed-a']]);
});

test('care to come is one row for each week, from Monday, under its first day', () => {
  const tie = rule('tie', ofCrop, { start_days: 30 });
  const beds = garden(quarter('a'), quarter('b', { xCm: 50 }), quarter('c', { yCm: 100 }));
  const activities = [
    // Due on Wednesday 17 and Sunday 21 June, then on Monday 22.
    planting('2026-05-18', 'a'),
    planting('2026-05-22', 'b'),
    planting('2026-05-23', 'c'),
  ];
  assert.deepEqual(
    careRows(source({ beds, rules: [tie], activities })).map(({ state, date, beds: [{ areas }] }) => [
      state,
      date,
      areas.map(({ id }) => id),
    ]),
    [
      ['upcoming', '2026-06-17', ['a', 'b']],
      ['upcoming', '2026-06-22', ['c']],
    ],
  );
});

test('a row says the last day its care was done for its crops and on how many days of this year', () => {
  const activities = [
    done('care-1', { ruleId: 'hoe' }, '2025-09-01'),
    done('care-2', { ruleId: 'hoe' }, '2026-03-01'),
    done('care-3', { ruleId: 'hoe' }, '2026-05-20'),
    // The same day in another bed is one day; a skip, another rule and another crop are not care done.
    done('care-4', { ruleId: 'hoe' }, '2026-05-20', { bedId: 'bed-b' }),
    done('care-5', { ruleId: 'other' }, '2026-06-01'),
    done('care-6', { ruleId: 'hoe', cropIds: ['type-b'] }, '2026-06-02'),
  ];
  const marks = [skipped('mark-1', { day: '2026-06-05' })];
  const [row] = careRows(source({ rules: [hoe], activities, marks }));
  assert.deepEqual([row.lastDone, row.timesThisYear, row.date], ['2026-05-20', 2, '2026-06-19']);
  const [never] = careRows(source({ rules: [hoe] }));
  assert.deepEqual([never.lastDone, never.timesThisYear], [undefined, 0]);
});

test('what is due comes first, then by day, and on one day by kind and name', () => {
  const rules = [
    rule('weed', ofCrop, { ...allYear, repeat_days: 14 }),
    rule('spray', ofCrop, { kind: 'treatment', ...allYear, repeat_days: 14 }),
    rule('feed', ofCrop, { kind: 'feeding', start_days: 30 }),
    rule('cover', ofCrop, { kind: 'protection', start_days: 25 }),
    rule('airing', ofCrop, { ...allYear, repeat_days: 7 }),
  ];
  assert.deepEqual(
    careRows(source({ rules, activities: [planting('2026-05-20')] })).map(({ rule: { id }, state, date }) => [
      id,
      state,
      date,
    ]),
    [
      ['spray', 'due', '2026-05-20'],
      ['airing', 'due', '2026-05-20'],
      ['weed', 'due', '2026-05-20'],
      ['cover', 'upcoming', '2026-06-14'],
      ['feed', 'upcoming', '2026-06-19'],
    ],
  );
});

test('skipping a row marks each bed for its crops there, on today or on the day the care comes', () => {
  const beds = [
    { ...bed, areaPlan: areaPlan(patternArea('alternating', { id: 'a', lengthCm: 100 })) },
    {
      ...bed,
      id: 'bed-b',
      name: 'Second bed',
      areaPlan: areaPlan(quarter('c', { crop: { ...snapshot, id: 'crop-a' } })),
    },
  ];
  const weed = rule('weed', ofFamily, { ...allYear, repeat_days: 14 });
  const [row] = careRows(source({ beds, rules: [weed] }));
  const marks = skippedMarks(row, today);
  assert.deepEqual(marks, [
    { kind: 'skipped', ruleId: 'weed', cropId: 'crop-a', bedId: 'bed-a', areaIds: ['a'], day: today },
    { kind: 'skipped', ruleId: 'weed', cropId: 'crop-b', bedId: 'bed-a', areaIds: ['a'], day: today },
    { kind: 'skipped', ruleId: 'weed', cropId: 'crop-a', bedId: 'bed-b', areaIds: ['c'], day: today },
  ]);
  // Once set, the care comes back one interval later, everywhere.
  const set = marks.map((mark, index) => ({ ...mark, id: `mark-${index}`, gardenId: 'garden' }));
  assert.deepEqual(
    careRows(source({ beds, rules: [weed], marks: set })).map(({ state, date }) => [state, date]),
    [['upcoming', '2026-06-24']],
  );
  // A care still to come is skipped on its day.
  const [later] = careRows(source({ beds, rules: [weed], marks: set }));
  assert.deepEqual([...new Set(skippedMarks(later, today).map(({ day }) => day))], ['2026-06-24']);
});

test('not following a row marks its care for each of its crops', () => {
  const beds = garden(patternArea());
  const own = rule('weed-a', { crop_id: 'crop-a' }, { replaces_id: 'weed', ...allYear, repeat_days: 7 });
  const rules = [rule('weed', ofFamily, { ...allYear, repeat_days: 14 }), own];
  const [shared, single] = careRows(source({ beds, rules }));
  assert.deepEqual(notFollowedMarks(shared), [{ kind: 'not_followed', ruleId: 'weed', cropId: 'crop-b' }]);
  // The crop's own version is put aside under the rule first written.
  assert.deepEqual(notFollowedMarks(single), [{ kind: 'not_followed', ruleId: 'weed', cropId: 'crop-a' }]);
  const marks = [...notFollowedMarks(shared), ...notFollowedMarks(single)].map((mark, index) => ({
    ...mark,
    id: `mark-${index}`,
    gardenId: 'garden',
  }));
  assert.deepEqual(careRows(source({ beds, rules, marks })), []);
});

test('the care of one bed, or of one area of it, is the care of the crops that stand there', () => {
  const second = { ...bed, id: 'bed-b', name: 'Second bed' };
  const beds = [
    { ...bed, areaPlan: areaPlan(quarter('a'), patternArea('single', { id: 'b', xCm: 50, widthCm: 50 })) },
    { ...second, areaPlan: areaPlan(quarter('c')) },
  ];
  const rules = [rule('weed', ofFamily, { ...allYear, repeat_days: 14 })];
  const places = (place) =>
    careRows(source({ beds, rules, place })).map(({ crops, beds: found }) => [
      crops.map(({ id }) => id),
      found.map(({ id, areas }) => [id, areas.map((area) => area.id)]),
    ]);
  const [[everyCrop, everywhere]] = places(undefined);
  assert.deepEqual(everywhere, [
    ['bed-a', ['a', 'b']],
    ['bed-b', ['c']],
  ]);
  assert.deepEqual(places({ bedId: 'bed-a' }), [[everyCrop, [['bed-a', ['a', 'b']]]]]);
  assert.deepEqual(places({ bedId: 'bed-b' }), [[[snapshot.id], [['bed-b', ['c']]]]]);
  // An area's care names the crops of that area alone.
  assert.deepEqual(places({ bedId: 'bed-a', areaId: 'a' }), [[[snapshot.id], [['bed-a', ['a']]]]]);
  assert.deepEqual(places({ bedId: 'bed-a', areaId: 'c' }), []);
  assert.deepEqual(places({ bedId: 'no-bed' }), []);
  // Of the crops of a place, those asked for alone: by crop, or by crop and cultivar.
  assert.deepEqual(places({ bedId: 'bed-a', cropKeys: [snapshot.id] }), [[[snapshot.id], [['bed-a', ['a', 'b']]]]]);
  assert.deepEqual(places({ bedId: 'bed-a', areaId: 'a', cropKeys: [snapshot.id] }), [
    [[snapshot.id], [['bed-a', ['a']]]],
  ]);
  assert.deepEqual(places({ bedId: 'bed-a', areaId: 'a', cropKeys: ['no-crop', `${snapshot.id}:early`] }), []);
});

// The crop of the fixtures in one area, two others of its family in the next, with advice and
// care by days among their rules.
const advised = {
  beds: garden(quarter('a'), patternArea('alternating', { id: 'b', xCm: 50, widthCm: 50 })),
  rules: [
    rule('water', ofFamily, { notes: 'At the foot of the plant.' }),
    rule('shade', ofCrop, { kind: 'protection' }),
    rule('weed', ofFamily, { ...allYear, repeat_days: 14 }),
    // Care of the planting day belongs to the planting work.
    rule('hole', ofCrop, { start_days: 0 }),
    // Advice switched off for a crop is not its advice.
    rule('mulch', ofFamily),
    rule('mulch-off', ofCrop, { replaces_id: 'mulch', applies: false }),
  ],
};

const advice = (place) =>
  careAdvice({ ...advised, activities: [], place }).map(({ rule: { id }, crops }) => [
    id,
    crops.map((crop) => crop.id),
  ]);

test('care without days or season is advice, never a row of the care to do', () => {
  assert.deepEqual(
    careRows(source(advised)).map(({ rule: { id } }) => id),
    ['weed'],
  );
});

test('advice is listed by kind then by name, with the crops that follow it', () => {
  // By kind, as the catalogue lists them, then by name.
  assert.deepEqual(advice(undefined), [
    ['shade', [snapshot.id]],
    ['mulch', ['crop-a', 'crop-b']],
    ['water', [snapshot.id, 'crop-a', 'crop-b']],
  ]);
});

test('the advice of one area is the advice of the crops that stand there', () => {
  assert.deepEqual(advice({ bedId: bed.id, areaId: 'a' }), [
    ['shade', [snapshot.id]],
    ['water', [snapshot.id]],
  ]);
  assert.deepEqual(advice({ bedId: bed.id, areaId: 'b' }), [
    ['mulch', ['crop-a', 'crop-b']],
    ['water', ['crop-a', 'crop-b']],
  ]);
  assert.deepEqual(advice({ bedId: 'no-bed' }), []);
});

// A care done in two: a cover of the planting day, and a net asked in its season.
const cover = rule('cover', ofCrop, { start_days: 0, then_name: 'Take it off', then_days: 10 });
const net = rule('net', ofCrop, { start_month: 7, end_month: 8, then_name: 'Take the net down', then_days: null });

const steps = (values) =>
  careRows(source(values)).map(({ rule: { id }, step, state, date }) => [id, step, state, date]);

test('care of the planting day done in two is asked for its second step alone, days after the planting', () => {
  const planted = planting('2026-06-05');
  const after = (values = {}, activities = [planted]) => steps({ rules: [cover], activities, ...values });
  assert.deepEqual(after(), [['cover', 2, 'upcoming', '2026-06-15']]);
  // Once its day comes it is due, for two weeks.
  assert.deepEqual(after({ today: '2026-06-29' }), [['cover', 2, 'due', '2026-06-15']]);
  assert.deepEqual(after({ today: '2026-06-30' }), []);
  // Without a planting day nothing says when it was laid.
  assert.deepEqual(after({}, []), []);
  // Planned, it is in the calendar; done or skipped, it is not asked again.
  const link = { ruleId: 'cover', step: 2 };
  const planned = care('off', link, { plannedDate: '2026-06-14' });
  assert.deepEqual(after({}, [planted, planned]), [['cover', 2, 'planned', '2026-06-14']]);
  assert.deepEqual(after({}, [planted, done('off', link, '2026-06-09')]), []);
  assert.deepEqual(after({ marks: [skipped('skip', { ruleId: 'cover', day: '2026-06-08' })] }), []);
});

// The steps the net asks on a day, and its first step done.
const netOn = (today, activities = [], marks = []) => steps({ today, rules: [net], activities, marks });
const laid = done('laid', { ruleId: 'net' }, '2026-07-10');

test('the second step of a care comes once the first is done', () => {
  assert.deepEqual(netOn('2026-07-05'), [['net', 1, 'due', '2026-07-01']]);
  assert.deepEqual(netOn('2026-07-11', [laid]), [['net', 2, 'upcoming', '2026-08-31']]);
});

test('a second step stays asked past its day, beside the first of the next season', () => {
  assert.deepEqual(netOn('2026-10-01', [laid]), [
    ['net', 2, 'due', '2026-08-31'],
    ['net', 1, 'upcoming', '2027-07-01'],
  ]);
});

test('a care whose two steps are done asks for none in its season', () => {
  const down = done('down', { ruleId: 'net', step: 2 }, '2026-08-20');
  assert.deepEqual(netOn('2026-08-21', [laid, down]), []);
});

test('a first step skipped asks for neither step', () => {
  // A skip names no step: it is both.
  assert.deepEqual(netOn('2026-07-05', [], [skipped('skip', { ruleId: 'net', day: '2026-07-03' })]), []);
});

test('both steps of a care are planned each on its day', () => {
  const activities = [
    care('lay', { ruleId: 'net' }, { plannedDate: '2026-07-10' }),
    care('down', { ruleId: 'net', step: 2 }, { plannedDate: '2026-08-31' }),
  ];
  assert.deepEqual(steps({ rules: [net], activities }), [
    ['net', 1, 'planned', '2026-07-10'],
    ['net', 2, 'planned', '2026-08-31'],
  ]);
});

test('neither step of a care is asked where the care is not followed', () => {
  const marks = [notFollowed('left', 'net', snapshot.id)];
  assert.deepEqual(steps({ today: '2026-07-05', rules: [net], marks }), []);
});
