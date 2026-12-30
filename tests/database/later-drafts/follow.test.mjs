/*
 * A change to the areas of a draft reaches the open drafts made after it, for the areas that are
 * still the same there; what was changed in the later draft stays, and an area without room waits.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, garden, early;
const { one, user, save, record, createGarden, latestRecord } = activityCalls(() => db);

const area = (areaId, xCm, values = {}) =>
  patternArea('single', { id: areaId, xCm, widthCm: 50, lengthCm: 50, rowCount: 1, ...values });

const left = area('left', 0);
const middle = area('middle', 100);
const right = area('right', 200);
const plan = (...areas) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }] });
const now = (draft) => one('select * from public.garden_drafts where id=$1', [draft.id]);
const areasOf = ({ document }) => document.beds[0].areaPlan.areas;
const places = (draft) => areasOf(draft).map((item) => [item.id, item.xCm, item.widthCm]);
const missed = ({ missed_areas: areas }) => areas.map((item) => [item.title, item.bedId, item.area.id]);

// Saves the draft again with these areas, or as `document`.
const change = async (draft, ...areas) => {
  const { document, version } = await now(draft);
  const next = typeof areas[0] === 'function' ? areas[0](document) : { ...document, ...plan(...areas) };
  return save(garden, next, draft.id, version);
};

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

beforeEach(async () => {
  garden = await createGarden(plan());
  early = await save(garden, plan(left, middle, right));
});

after(() => db.close());

test('areas that are still the same follow: moved, resized, added and removed', async () => {
  const later = await save(garden, early.document);
  await change(early, { ...left, widthCm: 80 }, { ...middle, xCm: 120 }, area('new', 200));
  const followed = await now(later);
  assert.deepEqual(places(followed), [
    ['left', 0, 80],
    ['middle', 120, 50],
    ['new', 200, 50],
  ]);
  assert.deepEqual([followed.version, missed(followed)], [2, []]);
  // An editor that still holds the draft as it was cannot write over the change.
  await rejectsWith(save(garden, later.document, later.id, later.version), '40001');
});

test('an area changed in the later draft stays its own, and nothing goes back to the earlier one', async () => {
  const later = await save(garden, early.document);
  await change(later, left, { ...middle, widthCm: 60 }, right);
  assert.deepEqual(places(await now(early)), places(early));
  await change(early, { ...left, widthCm: 60 }, { ...middle, widthCm: 80 });
  assert.deepEqual(places(await now(later)), [
    ['left', 0, 60],
    ['middle', 100, 60],
  ]);
});

test('turns follow on their own, as a draft made from a record has none', async () => {
  const roomy = { ...left, widthCm: 100, lengthCm: 100, rowCount: 2 };
  const turns = { turns: 2, intervalDays: 14 };
  await change(early, { ...roomy, succession: turns }, right);
  const recorded = await save(garden, plan(roomy, right));
  const copy = await save(garden, (await now(early)).document);
  await change(early, { ...roomy, yCm: 10, succession: { ...turns, intervalDays: 30 } }, right);
  const [withoutTurns] = areasOf(await now(recorded));
  assert.deepEqual([withoutTurns.yCm, withoutTurns.succession], [10, undefined]);
  const [inTurns] = areasOf(await now(copy));
  assert.deepEqual([inTurns.yCm, inTurns.succession.intervalDays], [10, 30]);
  // Turns given now reach both.
  await change(early, { ...roomy, yCm: 10 }, right);
  await change(early, { ...roomy, yCm: 10, succession: turns }, right);
  assert.deepEqual(areasOf(await now(recorded))[0].succession, turns);
});

test('a mulch laid a layer at a time follows too, on its own', async () => {
  const layer = (name) => ({ id: `${name}-left`, material: { id: name, name, notes: '', version: 1 } });
  const mulched = { ...left, mulch: [layer('straw'), layer('leaves')] };
  await change(early, mulched, right);
  const later = await save(garden, plan(mulched, right));
  await change(early, { ...mulched, mulchByLayer: true }, right);
  assert.equal(areasOf(await now(later))[0].mulchByLayer, true);
  await change(early, mulched, right);
  assert.deepEqual(areasOf(await now(later))[0], areasOf(await now(early))[0]);
});

test('a change without room is refused area by area, named in the later draft, and tried again', async () => {
  const later = await save(garden, plan(left, { ...middle, xCm: 60, widthCm: 100 }, right));
  await change(early, { ...left, widthCm: 80 }, middle, { ...right, widthCm: 40 });
  const kept = await now(later);
  assert.deepEqual(places(kept), [
    ['left', 0, 50],
    ['middle', 60, 100],
    ['right', 200, 40],
  ]);
  assert.deepEqual(missed(kept), [['Plan', bed.id, 'left']]);
  await change(early, { ...left, widthCm: 60 }, middle, { ...right, widthCm: 40 });
  const fits = await now(later);
  assert.deepEqual([places(fits)[0], missed(fits)], [['left', 0, 60], []]);
});

test('the areas without room are named until the later draft is saved', async () => {
  const later = await save(garden, plan(left, area('own', 100), right));
  await change(early, left, right, area('new', 80));
  assert.deepEqual(missed(await now(later)), [['Plan', bed.id, 'new']]);
  await change(early, left, right, area('new', 90));
  assert.deepEqual(missed(await now(later)), [['Plan', bed.id, 'new']], 'an area is named once');
  await change(later, (document) => document);
  assert.deepEqual(missed(await now(later)), []);
  await change(early, left, right, area('new', 150));
  assert.deepEqual(
    places(await now(later)).map(([areaId]) => areaId),
    ['left', 'own', 'right'],
  );
});

test('an area that went to make room for one refused comes back', async () => {
  const later = await save(garden, plan(left, middle, area('own', 150)));
  await change(early, left, area('new', 100, { widthCm: 80 }), right);
  const kept = await now(later);
  assert.deepEqual(
    places(kept).map(([areaId]) => areaId),
    ['left', 'middle', 'own'],
  );
  assert.deepEqual(missed(kept), [['Plan', bed.id, 'new']]);
});

test('a crop new to its area brings its seedbed link, and one that is gone takes its own', async () => {
  const { crop } = left.pattern;
  const link = (areaId, cropKey) => ({ bedId: bed.id, areaId, cropKey, transplantOnly: true });
  const linked = (document, ...links) => ({ ...document, seedbed: { links, manual: [] } });
  await change(early, () => linked(plan(left, middle), link('left', crop.id), link('middle', crop.id)));
  const later = await save(garden, (await now(early)).document);
  const other = { ...left, pattern: { ...left.pattern, crop: { ...crop, id: 'other', name: 'Other' } } };
  await change(early, () => linked(plan(other), link('left', 'other')));
  const { document } = await now(later);
  assert.deepEqual(document.seedbed, { links: [link('left', 'other')], manual: [] });
  assert.equal(document.beds[0].areaPlan.areas[0].pattern.crop.name, 'Other');
});

test('a closed draft and one recorded as a whole stay as they are', async () => {
  const recorded = await save(garden, early.document);
  await record(recorded, '2026-03-02');
  const closed = await save(garden, early.document);
  await record(closed, '2026-03-02');
  await one('select public.set_garden_draft_closed($1,$2,$3,true)', [garden, closed.id, closed.version]);
  await change(early, left);
  for (const draft of [recorded, closed]) assert.deepEqual(places(await now(draft)), places(early));
  assert.deepEqual((await latestRecord(garden)).scene.beds, early.document.beds);
});

test('beds are each draft’s own: a bed resized, or not in the later draft, changes nothing there', async () => {
  const wide = await save(garden, early.document);
  const bare = await save(garden, { ...base, beds: [] });
  const bigger = { ...bed, widthCm: 300, areaPlan: patternPlan({ ...left, widthCm: 60 }, middle, right) };
  await change(early, (document) => ({ ...document, beds: [bigger] }));
  assert.deepEqual(places(await now(wide)), places(early));
  assert.deepEqual([(await now(bare)).document.beds, (await now(bare)).version], [[], 1]);
  const { data } = await one('select public.export_garden($1) as data', [garden]);
  assert.ok(data.drafts.every((draft) => !('missed_areas' in draft)));
  assert.ok((await one("select public.import_garden($1,'UTC',$2) as made", [id(), data])).made);
});
