/*
 * The care of the planting day: the care rules asked on the day a crop goes in the ground, for
 * the crops an activity plants, sows or transplants, as lines of that work.
 * See docs/activities.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { careRule } from '../../support/fixtures/care.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/planting-day-care.ts', 'planting-day-care');
after(cleanupModules);

const rule = (id, owner, values = {}) =>
  careRule({
    id,
    kind: 'protection',
    name: id,
    start_days: 0,
    ...owner,
    ...values,
  });

// Another crop of the same family, and one cultivar of it.
const other = { ...snapshot, id: 'other', name: 'Other' };
const early = { ...other, cultivarId: 'early', cultivarName: 'Early', cultivarVersion: 1 };

const garden = {
  id: 'garden',
  name: 'Garden',
  version: 1,
  dimensions: { widthCm: 900, lengthCm: 900 },
  beds: [
    {
      ...bed,
      areaPlan: areaPlan(
        rows({ id: 'a', widthCm: 30 }),
        rows({ id: 'b', xCm: 30, widthCm: 30, crop: other }),
        broadcast({ id: 'c', xCm: 60, widthCm: 40, purpose: 'crop', sowing: { kind: 'crop', crop: early } }),
      ),
    },
  ],
};

const references = (...rules) => ({
  care_rules: rules,
  plantCatalogue: {
    families: [],
    rules: [],
    crops: [snapshot, other].map(({ id, familyId }) => ({ id, familyId })),
  },
});

const ofFamily = { family_id: snapshot.familyId };
const planting = { type: 'planting', bedId: bed.id };

const care = (activity, tables, day) =>
  model
    .plantingDayCare(activity, { garden, day }, tables)
    .map(({ rule: { id }, crops }) => [id, crops.map((crop) => crop.cultivarId ?? crop.id)]);

test('care of the planting day is asked of the crops an activity plants, sows or transplants', () => {
  const tables = references(
    rule('net', ofFamily),
    rule('collar', { crop_id: 'other' }),
    // Care that repeats from the first day, care for later and advice are no part of the planting work.
    rule('water', ofFamily, { repeat_days: 2 }),
    rule('hoe', ofFamily, { start_days: 20 }),
    rule('advice', ofFamily, { start_days: null }),
  );
  // By kind, then by name, whatever the crops.
  assert.deepEqual(care(planting, tables), [
    ['collar', ['other', 'early']],
    ['net', [snapshot.id, 'other', 'early']],
  ]);
  assert.deepEqual(care({ ...planting, areaId: 'a' }, tables), [['net', [snapshot.id]]]);
  // A sowing broadcast is a planting too.
  assert.deepEqual(care({ ...planting, areaId: 'c' }, tables), [
    ['collar', ['early']],
    ['net', ['early']],
  ]);
  assert.deepEqual(care({ type: 'transplant', seedbedLines: [{ crop: other }] }, tables), [
    ['collar', ['other']],
    ['net', ['other']],
  ]);
  assert.deepEqual(care({ type: 'mulch', bedId: bed.id }, tables), []);
  assert.deepEqual(care({ type: 'care', bedId: bed.id }, tables), []);
  // Until the catalogue is read there is nothing to add.
  assert.deepEqual(care(planting, null), []);
});

test('a crop or a cultivar has the care as it wrote it, and none where it left it out', () => {
  const tables = references(
    rule('net', ofFamily, { notes: 'Any net.' }),
    rule('fine-net', { crop_id: 'other' }, { replaces_id: 'net', notes: 'A fine net.' }),
    rule('no-net', { cultivar_id: 'early' }, { replaces_id: 'net', applies: false }),
  );
  assert.deepEqual(care(planting, tables), [
    ['fine-net', ['other']],
    ['net', [snapshot.id]],
  ]);
});

test('care with a season is left out of work planned for a day outside it', () => {
  const tables = references(rule('shade', ofFamily, { start_month: 6, end_month: 8 }));
  const area = { ...planting, areaId: 'a' };
  assert.deepEqual(care(area, tables, '2026-07-10'), [['shade', [snapshot.id]]]);
  assert.deepEqual(care(area, tables, '2026-04-10'), []);
  // Work with no day yet keeps the line: the day may fall in the season.
  assert.deepEqual(care(area, tables), [['shade', [snapshot.id]]]);
  assert.equal(model.isCareSeason(rule('any', ofFamily), '2026-01-01'), true);
  const winter = rule('winter', ofFamily, { start_month: 11, end_month: 2 });
  assert.deepEqual(
    ['2026-12-01', '2027-01-31', '2026-03-01'].map((day) => model.isCareSeason(winter, day)),
    [true, true, false],
  );
});

test('the line of a care done in two says its second step, with its day when the work has one', () => {
  const { t, locale } = model.createI18n('en');
  const words = { t, locale, display: model.catalogueText(model.emptyTranslations, 'en') };
  const cover = rule('cover', ofFamily, { name: 'Cover', then_name: 'Uncover', then_days: 10 });
  const tables = references(cover);
  const area = { ...planting, areaId: 'a' };
  const line = (day) => model.plantingDayCareLine(model.plantingDayCare(area, { garden, day }, tables)[0], words).text;
  assert.equal(line('2026-04-15'), `Cover: ${snapshot.name}. Then: Uncover · Apr 25, 2026.`);
  assert.equal(line(undefined), `Cover: ${snapshot.name}. Then, after 10 days: Uncover.`);
});

test('the line of a care names it, its crops and what the catalogue says to do', () => {
  const { t, locale } = model.createI18n('en');
  const words = { t, locale, display: model.catalogueText(model.emptyTranslations, 'en') };
  const net = rule('net', ofFamily, { name: 'Cover with a net', notes: 'Close it at the ground.' });
  assert.deepEqual(model.plantingDayCareLine({ rule: net, crops: [snapshot, early] }, words), {
    key: 'care:net',
    text: `Cover with a net: ${snapshot.name} and Other · Early. Close it at the ground.`,
  });
  const bare = model.plantingDayCareLine({ rule: { ...net, notes: '' }, crops: [snapshot] }, words);
  assert.equal(bare.text, `Cover with a net: ${snapshot.name}.`);
  // A line is never longer than a work item may be.
  const long = model.plantingDayCareLine({ rule: { ...net, notes: 'x'.repeat(600) }, crops: [snapshot] }, words);
  assert.equal(long.text.length, 500);
  assert.equal(long.text.at(-1), '…');
});
