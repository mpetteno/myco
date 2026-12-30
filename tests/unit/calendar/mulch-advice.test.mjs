/*
 * The advice on mulching a crop: the mulch rules it follows, the days their mulch is laid for a
 * planting, and the reminder of a crop that stands in an area without mulch among the care to do.
 * See docs/activities.md, "Advice on mulching".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { mulchRule } from '../../support/fixtures/care.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { careAdvice, careRows, mulchDays, mulchReminderDay, mulchRulesOf, nextCareDay, skippedMarks, standingCrops } =
  await loadModule('tests/support/modules/care.ts', 'mulch-advice');

after(cleanupModules);

const rule = (id, values = {}) => mulchRule({ id, crop_id: snapshot.id, name: id, ...values });

const straw = rule('straw', { start_days: 14 });
const transplanted = { day: '2026-05-03', method: 'transplant' };
const LAST_DAY = '9999-12-31';

test('a crop follows the mulch rules of its family and crop as it has them, and none it leaves out', () => {
  const ofFamily = rule('family straw', { crop_id: null, family_id: snapshot.familyId });
  const own = rule('own straw', { replaces_id: 'family straw', start_days: 21 });
  const hoe = rule('hoe', { kind: 'plant_work', mulch_advice: null, mulch_form: null, repeat_days: 14 });
  const other = rule('other', { crop_id: 'another crop' });
  const ids = (rules) => mulchRulesOf(rules, snapshot).map(({ id }) => id);
  assert.deepEqual(ids([ofFamily, straw, hoe, other]), ['straw', 'family straw']);
  assert.deepEqual(ids([ofFamily, own]), ['own straw']);
  assert.deepEqual(ids([ofFamily, { ...own, applies: false }]), []);
});

test('a loose mulch waits its days after the planting, then can be laid while the crop stands', () => {
  assert.deepEqual(mulchDays(straw, transplanted), { start: '2026-05-17', end: LAST_DAY });
  // Without days it is laid from the planting day.
  assert.deepEqual(mulchDays(rule('now'), transplanted), { start: '2026-05-03', end: LAST_DAY });
});

test('a loose mulch waits the days of a sowing after one, those of a planting otherwise', () => {
  const both = rule('both', { start_days: 14, sowing_start_days: 30 });
  assert.equal(mulchDays(both, transplanted).start, '2026-05-17');
  assert.equal(mulchDays(both, { day: '2026-05-03', method: 'direct_sowing' }).start, '2026-06-02');
  // A planting that does not say how counts as a transplant; a sowing without days of its own waits as one.
  assert.equal(mulchDays(both, { day: '2026-05-03' }).start, '2026-05-17');
  assert.equal(mulchDays(straw, { day: '2026-05-03', method: 'direct_sowing' }).start, '2026-05-17');
});

test('a loose mulch keeps to the months of its rule and ends on its last day or with its season', () => {
  const summer = rule('summer', { start_days: 14, start_month: 6, end_month: 8 });
  assert.deepEqual(mulchDays(summer, transplanted), { start: '2026-06-01', end: '2026-08-31' });
  assert.deepEqual(mulchDays(summer, { day: '2026-07-10' }), { start: '2026-07-24', end: '2026-08-31' });
  // Planted when the season is over, it waits for the next one.
  assert.deepEqual(mulchDays(summer, { day: '2026-08-25' }), { start: '2027-06-01', end: '2027-08-31' });
  const short = { ...summer, end_days: 60 };
  assert.deepEqual(mulchDays(short, transplanted), { start: '2026-06-01', end: '2026-07-02' });
  // The next season comes after the last day: there is no day to lay it.
  assert.equal(mulchDays(short, { day: '2026-08-25' }), undefined);
  // A season over the new year ends in its last month of the year after.
  const winter = rule('winter', { start_month: 11, end_month: 2 });
  assert.deepEqual(mulchDays(winter, { day: '2026-10-20' }), { start: '2026-11-01', end: '2027-02-28' });
  assert.deepEqual(mulchDays(winter, { day: '2027-01-15' }), { start: '2027-01-15', end: '2027-02-28' });
  const toDecember = rule('autumn', { start_month: 10, end_month: 12 });
  assert.equal(mulchDays(toDecember, { day: '2026-10-20' }).end, '2026-12-31');
});

test('a sheet goes down in the week before the planting, in its months; a rule that says better without has no day', () => {
  const film = rule('film', { mulch_form: 'sheet', start_days: 14 });
  assert.deepEqual(mulchDays(film, transplanted), { start: '2026-04-26', end: '2026-05-03' });
  const early = { ...film, start_month: 2, end_month: 4 };
  assert.deepEqual(mulchDays(early, { day: '2026-04-10' }), { start: '2026-04-03', end: '2026-04-10' });
  assert.equal(mulchDays(early, transplanted), undefined);
  assert.equal(mulchDays(rule('bare', { mulch_advice: 'avoid', mulch_form: null }), transplanted), undefined);
  // A rule that names neither form is timed as its layers are laid; one that names a form keeps it.
  const either = rule('either', { mulch_form: null, start_days: 14 });
  assert.deepEqual(mulchDays(either, transplanted, 'sheet'), { start: '2026-04-26', end: '2026-05-03' });
  assert.deepEqual(mulchDays(either, transplanted, 'loose'), mulchDays(either, transplanted));
  assert.equal(mulchDays(either, transplanted).start, '2026-05-17');
  assert.deepEqual(mulchDays(film, transplanted, 'loose'), { start: '2026-04-26', end: '2026-05-03' });
});

// The day a mulch is recalled for a crop transplanted on 3 May into an area without mulch.
const standing = { planted: '2026-05-03', method: 'transplant', mulched: false };

const reminderDay = (asked, today, values = {}, handled) =>
  mulchReminderDay(asked, { ...standing, ...values }, { today, handled });

test('a crop without mulch is recalled from the first day of an advised loose mulch', () => {
  assert.equal(reminderDay(straw, '2026-05-10'), '2026-05-17');
  assert.equal(reminderDay(straw, '2026-09-10'), '2026-05-17');
  assert.equal(reminderDay(straw, '2026-09-10', { mulched: true }), undefined);
});

test('a mulch skipped since the planting is not recalled again', () => {
  assert.equal(reminderDay(straw, '2026-09-10', {}, '2026-05-20'), undefined);
  // A skip made for an earlier planting of the area does not count for this one.
  assert.equal(reminderDay(straw, '2026-09-10', {}, '2026-04-01'), '2026-05-17');
});

test('a mulch is recalled until the last day of its rule', () => {
  assert.equal(reminderDay({ ...straw, end_days: 60 }, '2026-07-02'), '2026-05-17');
  assert.equal(reminderDay({ ...straw, end_days: 60 }, '2026-07-03'), undefined);
});

test('a mulch is recalled only when it is advised and is not a sheet', () => {
  // A sheet cannot go under plants that are in.
  assert.equal(reminderDay({ ...straw, mulch_advice: 'optional' }, '2026-05-20'), undefined);
  assert.equal(reminderDay({ ...straw, mulch_form: 'sheet' }, '2026-05-20'), undefined);
  assert.equal(reminderDay({ ...straw, mulch_form: null }, '2026-05-20'), '2026-05-17');
});

test('a crop whose planting day is not known is recalled in the season of the rule alone, once each season', () => {
  const unknown = { planted: undefined, method: undefined };
  const summer = rule('summer', { start_days: 14, start_month: 6, end_month: 8 });
  assert.equal(reminderDay(straw, '2026-05-20', unknown), undefined);
  assert.equal(reminderDay(summer, '2026-05-20', unknown), '2026-06-01');
  assert.equal(reminderDay(summer, '2026-07-20', unknown), '2026-06-01');
  assert.equal(reminderDay(summer, '2026-07-20', unknown, '2026-06-05'), undefined);
  assert.equal(reminderDay(summer, '2026-07-20', unknown, '2025-07-18'), '2026-06-01');
  assert.equal(reminderDay(summer, '2026-09-01', unknown), '2027-06-01');
});

test('a mulch rule is no care to do by itself, no advice to read and no line of the planting work', () => {
  assert.equal(nextCareDay(straw, { today: '2026-06-01', planted: '2026-05-03' }), undefined);
  const beds = [{ ...bed, areaPlan: areaPlan(rows()) }];
  const text = rule('text', { mulch_advice: 'optional' });
  assert.deepEqual(careAdvice({ beds, rules: [text], activities: [] }), []);
});

const planting = (completedDate, activityType = 'transplant') => ({
  id: `planting-${completedDate}`,
  activityType,
  status: 'completed',
  bedId: bed.id,
  plannedDate: completedDate,
  completedDate,
  planted: [{ bedId: bed.id, areaId: 'area-a', cropKey: snapshot.id }],
});

const layer = { id: 'layer', material: { id: 'straw', name: 'Straw', notes: '', version: 1, estimateMode: 'bulk' } };

// A crop transplanted on 3 May into an area without mulch, seen on 20 May.
const bare = [{ ...bed, areaPlan: areaPlan(rows()) }];
const source = { today: '2026-05-20', beds: bare, rules: [straw], activities: [planting('2026-05-03')], marks: [] };

test('the care to do recalls the mulch of a crop that stands without one', () => {
  const [crop] = standingCrops(bare, source.activities);
  assert.deepEqual([crop.planted, crop.method, crop.mulched], ['2026-05-03', 'transplant', false]);
  const [row] = careRows(source);
  assert.deepEqual(
    [row.rule.id, row.state, row.date, row.beds[0].areas[0].id],
    ['straw', 'due', '2026-05-17', 'area-a'],
  );
  assert.equal(careRows({ ...source, today: '2026-05-10' })[0].state, 'upcoming');
});

test('the mulch of a crop sown in place is recalled after the days of a sowing', () => {
  const sown = {
    ...source,
    rules: [{ ...straw, sowing_start_days: 30 }],
    activities: [planting('2026-05-03', 'planting')],
  };
  assert.deepEqual(
    [standingCrops(bare, sown.activities)[0].method, careRows(sown)[0].date],
    ['direct_sowing', '2026-06-02'],
  );
});

test('once the area has a layer no mulch is recalled', () => {
  const mulched = [{ ...bed, areaPlan: areaPlan(rows({ mulch: [layer] })) }];
  assert.equal(standingCrops(mulched, source.activities)[0].mulched, true);
  assert.deepEqual(careRows({ ...source, beds: mulched }), []);
});

test('no mulch is recalled while one planned on the calendar lays a layer in the area', () => {
  const toLay = { id: 'mulch', activityType: 'mulch', status: 'planned', bedId: bed.id, plannedDate: '2026-05-24' };
  const planned = { ...toLay, mulched: [{ bedId: bed.id, areaId: 'area-a' }] };
  assert.deepEqual(careRows({ ...source, activities: [...source.activities, planned] }), []);
  const elsewhere = { ...toLay, mulched: [{ bedId: bed.id, areaId: 'area-b' }] };
  assert.equal(careRows({ ...source, activities: [...source.activities, elsewhere] }).length, 1);
  // One that is done says nothing: the area does.
  const laid = { ...planned, status: 'completed', completedDate: '2026-05-18' };
  assert.equal(careRows({ ...source, activities: [...source.activities, laid] }).length, 1);
});

test('a skip puts the mulch recalled aside, until the area is planted again', () => {
  const [row] = careRows(source);
  const marks = skippedMarks(row, source.today).map((mark, index) => ({
    ...mark,
    id: `mark-${index}`,
    gardenId: 'garden',
  }));
  assert.deepEqual(careRows({ ...source, marks }), []);
  // The area planted again asks again.
  const again = [...source.activities, planting('2026-08-01')];
  assert.equal(careRows({ ...source, today: '2026-08-20', activities: again, marks })[0].date, '2026-08-15');
});
