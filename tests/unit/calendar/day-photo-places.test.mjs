/* The places whose final photos of a day are shown. See docs/activities.md, "Photos". */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayPhotoPlaces } from '../../../src/domain/calendar/workPhotos.ts';

const DAY = '2026-05-03';

const work = (bedName, values) => ({
  date: DAY,
  status: 'completed',
  bedId: bedName && `id of ${bedName}`,
  bedName: bedName || undefined,
  ...values,
});

const names = (photos, entries, place) =>
  dayPhotoPlaces(photos, entries, { day: DAY, ...place }).map(({ of, bedName }) => bedName ?? of.bedId ?? 'garden');

const busy = [work('Bed 10'), work('Bed 2'), work('Bed 2'), work(''), work('Bed 3', { status: 'planned' })];

test('with every bed, a day shows the garden and then each bed worked, once and by name', () => {
  assert.deepEqual(names({}, busy, { everyBed: true }), ['garden', 'Bed 2', 'Bed 10']);
  assert.deepEqual(names({}, busy), ['garden'], 'otherwise a bed shows once it has photos');
  assert.deepEqual(names({ [`${DAY}:id of Bed 10`]: ['a'] }, busy), ['garden', 'Bed 10']);
});

test('with every bed, a day with one activity shows only what has photos', () => {
  const one = [work('Bed 2'), work('Bed 10', { date: '2026-05-04' })];
  assert.deepEqual(names({}, one, { everyBed: true }), []);
  assert.deepEqual(names({ [`${DAY}:id of Bed 10`]: ['a'] }, one, { everyBed: true }), ['Bed 10']);
});

test('a bed asked for shows alone', () => {
  assert.deepEqual(names({ [`${DAY}:id of Bed 10`]: ['a'] }, busy, { bedId: 'id of Bed 2' }), ['Bed 2']);
});
