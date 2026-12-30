import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { draftProposals } = await loadModule('src/domain/activities/draftProposals.ts', 'activity-suggestions');

const { transplantArea } = await loadModule('src/domain/activities/transplantPositions.ts', 'suggestion-positions');

after(cleanupModules);

const leek = { ...snapshot, id: 'leek', name: 'Leek' };
const leekPattern = { kind: 'single', crop: leek, plantSpacingCm: 30 };
const leekArea = patternArea('single', { id: 'rows-1', pattern: leekPattern });

const garden = ({ areas = [leekArea], links = [], version = 4 } = {}) => ({
  id: 'garden',
  version,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed: { links, manual: [] },
});

const link = { bedId: bed.id, areaId: 'rows-1', cropKey: 'leek', transplantOnly: true };

const planting = {
  type: 'planting',
  bedId: bed.id,
  areaId: 'rows-1',
  changes: [{ facet: 'crop', bed: bed.id, area: 'rows-1', before: null, after: { pattern: leekPattern } }],
};

const review = (values = {}) => ({
  base: garden({ areas: [] }),
  baseId: 'record',
  baseVersion: 1,
  proposals: [planting],
  related: [],
  transplantReservations: [],
  ...values,
});

// The work of the draft but its dressings, which have tests of their own below.
const otherWork = (draft, reviewed) => draftProposals(draft, reviewed).filter(({ type }) => type !== 'care');

const types = (rows) => rows.map((row) => row.type);

test('a planting the seedbed does not feed is proposed as it is', () => {
  assert.deepEqual(otherWork(garden(), review()), [planting]);
});

test('a planting fed by the seedbed becomes a transplant of its crop, and a manual sowing a sowing', () => {
  const draft = { ...garden({ links: [link] }), seedbed: { links: [link], manual: [{ crop: leek, seeds: 5 }] } };
  const [transplant, sowing, ...rest] = otherWork(draft, review());
  assert.equal(transplant.type, 'transplant');
  assert.equal(transplant.transplantCropKey, 'leek');
  assert.deepEqual(
    transplant.changes.map((change) => change.facet),
    ['transplant-positions'],
  );
  assert.equal(sowing.type, 'seedbed_sowing');
  assert.deepEqual(
    sowing.seedbedLines.map((line) => [line.crop.id, line.planned, line.sources]),
    [['leek', 5, []]],
  );
  assert.deepEqual(rest, []);
});

test('a crop gets a transplant while a position is free, and none once scheduled transplants reserve them all', () => {
  const draft = garden({ links: [link] });
  const positions = transplantArea(draft, planting).points.map((point) => point.positionId);
  const reserving = (reserved) =>
    review({
      transplantReservations: [
        {
          id: 'transplant',
          changes: [
            { facet: 'transplant-positions', bed: bed.id, area: 'rows-1', transplantBatch: { positions: reserved } },
          ],
        },
      ],
    });
  assert.deepEqual(types(otherWork(draft, reserving(positions.slice(1)))), ['transplant']);
  assert.deepEqual(otherWork(draft, reserving(positions)), []);
});

test('a change that a planned activity already makes is not proposed again', () => {
  const planned = {
    id: 'planned',
    title: 'Plant',
    date: '2026-04-01',
    status: 'planned',
    sourceVersion: 4,
    ...planting,
  };
  assert.deepEqual(otherWork(garden(), review({ related: [planned] })), []);
});

test('a planting covered by a green manure cut done in this version of the garden is not proposed', () => {
  const cut = (sourceVersion) => ({
    id: 'cut',
    type: 'mulch',
    title: 'Cut',
    date: '2026-03-01',
    status: 'completed',
    sourceVersion,
    bedId: bed.id,
    areaId: 'rows-1',
    greenManureCut: { profile: 'autumn', sowingId: 'sowing' },
  });
  assert.deepEqual(otherWork(garden(), review({ related: [cut(4)] })), []);
  assert.deepEqual(otherWork(garden(), review({ related: [cut(3)] })), [planting]);
});

test('a sowing that a planned sowing already covers is not proposed again', () => {
  const draft = garden({ links: [link] });
  const [, sowing] = otherWork(draft, review());
  const planned = { ...sowing, id: 'sowing', title: 'Sow', date: '2026-03-01', status: 'planned', sourceVersion: 4 };
  assert.deepEqual(types(otherWork(draft, review({ related: [planned] }))), ['transplant']);
});

// Three areas of a bed, each under one layer, and the mulching of each that a review proposes.
const straw = (id) => ({ id: `straw-${id}`, material: { id: 'straw', name: 'Straw', notes: '', version: 1 } });
const film = (id) => ({ id: `film-${id}`, material: { id: 'film', name: 'Film', notes: '', version: 1 } });
const ids = ['rows-1', 'rows-2', 'rows-3'];

const mulchedWith = (...layers) =>
  garden({ areas: ids.map((id, index) => patternArea('single', { id, mulch: [layers[index](id)] })) });

const mulching = (area) => ({
  type: 'mulch',
  bedId: bed.id,
  areaId: area,
  changes: [{ facet: 'mulch', bed: bed.id, area, before: [], after: [straw(area)] }],
});

const mulchings = ids.map(mulching);
const alike = mulchedWith(straw, straw, straw);

// One activity of the bed for the areas of the given mulchings.
const together = (...proposals) => ({
  type: 'mulch',
  bedId: bed.id,
  changes: proposals.flatMap(({ changes }) => changes),
});

const onCalendar = (activity) => ({
  ...activity,
  id: 'planned',
  title: 'Mulch',
  date: '2026-04-01',
  status: 'planned',
  sourceVersion: 4,
});

test('the areas of a bed that need the same mulch get one activity', () => {
  const [whole, plants, ...rest] = otherWork(alike, review({ proposals: [...mulchings, planting] }));
  assert.deepEqual(whole, together(...mulchings));
  assert.deepEqual([plants, rest], [planting, []]);
});

test('an area that needs another mulch than the rest of its bed gets an activity of its own', () => {
  assert.deepEqual(otherWork(mulchedWith(straw, film, straw), review({ proposals: mulchings })), [
    together(mulchings[0], mulchings[2]),
    mulchings[1],
  ]);
});

test('an area mulched already, or planned on its own, leaves the others of its bed together', () => {
  assert.deepEqual(otherWork(alike, review({ proposals: mulchings.slice(1) })), [together(...mulchings.slice(1))]);
  const planned = onCalendar(mulchings[0]);
  assert.deepEqual(otherWork(alike, review({ proposals: mulchings, related: [planned] })), [
    together(...mulchings.slice(1)),
  ]);
});

test('the mulch of a whole bed on the calendar leaves none to propose', () => {
  const bedPlanned = onCalendar(together(...mulchings));
  assert.deepEqual(otherWork(alike, review({ proposals: mulchings, related: [bedPlanned] })), []);
});

// What is planted in the area `id`, in rows of one crop.
const planted = (id, crop, details = {}) =>
  patternArea('single', { id, pattern: { ...leekPattern, crop: { ...snapshot, id: crop, name: crop } }, ...details });

const plantingOf = (id) => ({ ...planting, areaId: id, changes: [{ ...planting.changes[0], area: id }] });

const onBed = (activity) => ({
  id: 'work',
  title: 'Work',
  date: '2026-03-01',
  status: 'planned',
  sourceVersion: 1,
  bedId: bed.id,
  ...activity,
});

// The areas a draft proposes to feed on a bed that stood with beans on `a` and squash on `b`.
const fed = (areas, { proposals = areas.map(({ id }) => plantingOf(id)), related = [] } = {}) =>
  draftProposals(
    garden({ areas }),
    review({ base: garden({ areas: [planted('a', 'bean'), planted('b', 'squash')] }), proposals, related }),
  )
    .filter(({ type }) => type === 'care')
    .map(({ bedId, dressedAreas }) => [bedId, dressedAreas]);

test('a bed used again gets one dressing, for the areas still to plant with other crops', () => {
  const changed = [planted('a', 'leek'), planted('b', 'kale')];
  assert.deepEqual(fed(changed), [[bed.id, ['a', 'b']]]);
  assert.deepEqual(fed([planted('a', 'leek'), planted('b', 'squash', { rowSpacingCm: 40 })]), [[bed.id, ['a']]]);
  assert.deepEqual(fed(changed, { proposals: [] }), [], 'nothing is left to plant');
  const scheduled = onBed({ ...plantingOf('b') });
  assert.deepEqual(fed(changed, { proposals: [], related: [scheduled] }), [[bed.id, ['b']]]);
});

test('no dressing is proposed for ground a preparation feeds, nor once one is planned or done', () => {
  const changed = [planted('a', 'leek'), planted('b', 'kale')];
  const change = (facet, area) => ({ facet, bed: bed.id, area, before: null, after: {} });
  const layout = (...changes) => ({ type: 'layout', bedId: bed.id, changes });
  const plantings = changed.map(({ id }) => plantingOf(id));
  const beside = (activity) => fed(changed, { proposals: [activity, ...plantings] });
  const after = (activity) => fed(changed, { related: [onBed(activity)] });
  assert.deepEqual(beside(layout(change('area', 'a'))), [[bed.id, ['b']]]);
  assert.deepEqual(beside(layout(change('bed', null))), []);
  assert.deepEqual(after({ ...layout(change('prepare-area', 'b')), status: 'completed' }), [[bed.id, ['a']]]);
  const amendments = [{ id: 'line', grams: 1000 }];
  assert.deepEqual(after({ type: 'care', amendments }), []);
  assert.deepEqual(after({ type: 'care', status: 'completed', completedAmendments: amendments }), []);
  assert.deepEqual(after({ type: 'care', status: 'cancelled', amendments }), [[bed.id, ['a', 'b']]]);
  assert.deepEqual(after({ type: 'care' }), [[bed.id, ['a', 'b']]], 'care without materials feeds nothing');
});
