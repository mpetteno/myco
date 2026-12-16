/*
 * Each repository maps the refusal codes it can meet to its own message. Several tables
 * map the same code, so the architecture check, which accepts a code any table maps,
 * would not notice a row gone from one of them. These tests name each table's rows for
 * the codes that more than one table maps.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const mappers = await loadModule('tests/repository/shared/error-codes-modules.ts', 'error-codes');

after(cleanupModules);

// The message key a mapper gives a refusal: some return the error, some the key itself.
const keyOf = (mapper, code) => {
  const result = mappers[mapper]({ code, message: 'Refused' }, 'fallback.key');
  return typeof result === 'string' ? result : result.translationKey;
};

const cases = {
  timelineError: {
    40001: 'timeline.conflict',
    42501: 'timeline.denied',
    P0002: 'timeline.denied',
    P4501: 'seedbed.balanceExceeded',
    P4503: 'history.bedConflict',
    22023: 'timeline.invalid',
    23514: 'timeline.invalid',
    22003: 'timeline.invalid',
    '22P02': 'timeline.invalid',
  },
  historyError: {
    40001: 'history.conflict',
    42501: 'history.accessRemoved',
    P0002: 'history.accessRemoved',
    P4501: 'seedbed.balanceExceeded',
    P4503: 'history.bedConflict',
    22023: 'history.invalid',
    23514: 'history.invalid',
  },
  taskError: {
    40001: 'calendar.conflict',
    42501: 'calendar.noAccess',
    P0002: 'calendar.noAccess',
    P4503: 'history.bedConflict',
    22023: 'calendar.invalid',
    23514: 'calendar.invalid',
  },
  noteError: { 40001: 'notes.conflict', 42501: 'notes.unavailable' },
  catalogueError: {
    40001: 'translation.errorStale',
    42501: 'translation.errorAdmin',
    23505: 'translation.errorDuplicate',
    23514: 'translation.errorFields',
    22003: 'translation.errorFields',
  },
  mulchCatalogueError: {
    42501: 'translation.errorAdmin',
    23505: 'mulch.duplicateMaterial',
    23514: 'mulch.invalidMaterial',
  },
  groundSaveError: { 23505: 'ground.invalid', 23514: 'ground.invalid' },
  translationError: {
    40001: 'translation.conflict',
    42501: 'translation.permission',
    22023: 'translation.invalid',
    23514: 'translation.invalid',
    22003: 'translation.invalid',
    '22P02': 'translation.invalid',
  },
  catalogueTransferError: { 42501: 'catalogueTransfer.errorAccess', 22023: 'catalogueTransfer.invalidFile' },
  gardenStorageError: { 42501: 'editor.permission', 23514: 'editor.invalidStorage' },
};

for (const [mapper, codes] of Object.entries(cases))
  test(`${mapper} gives its own message for the codes other tables also map`, () => {
    for (const [code, key] of Object.entries(codes)) assert.equal(keyOf(mapper, code), key, `${mapper} ${code}`);
  });

test('a timeline request refused as a duplicate reads as work already planned, not as a lost connection', () =>
  assert.equal(keyOf('timelineError', '23505'), 'timeline.activityPlanned'));

test('a date after today reads as such in history and in notes', () => {
  assert.equal(keyOf('historyError', 'P4522'), 'timeline.workFutureDate');
  assert.equal(keyOf('noteError', 'P4522'), 'notes.invalidDate');
});

test('a stale version is a conflict for every mapper that returns an error', () => {
  for (const mapper of ['timelineError', 'historyError', 'taskError', 'catalogueError', 'translationError'])
    assert.equal(mappers[mapper]({ code: '40001', message: 'Changed' }).conflict, true, mapper);
});

test('a timeline failure the app raised itself keeps its key; any other error without a code reads as a lost connection', () => {
  const own = new mappers.GardenStorageError('This activity is no longer pending.', {
    translationKey: 'timeline.plannedActivityChanged',
  });
  assert.equal(mappers.timelineError(own), own);
  const fault = mappers.timelineError(new TypeError("Cannot read properties of undefined (reading 'id')"));
  assert.equal(fault.translationKey, 'timeline.connection');
  assert.equal(mappers.timelineError(new Error('Answer lost')).translationKey, 'timeline.connection');
});

test('a catalogue entry removed by someone else reads as removed, apart from one that changed', () => {
  assert.equal(keyOf('catalogueError', 'P0002'), 'translation.errorRemoved');
  assert.equal(keyOf('translationError', 'P0002'), 'translation.errorRemoved');
});

test('a bed record that overlaps the recorded garden reads as a bed conflict under its own code', () => {
  for (const mapper of ['timelineError', 'historyError', 'taskError'])
    assert.equal(keyOf(mapper, 'P4503'), 'history.bedConflict', mapper);
});

test('a note someone deleted reads as deleted', { todo: 'red: a deleted note has its message (Stage 4 review)' }, () =>
  assert.equal(keyOf('noteError', 'P0002'), 'notes.deleted'),
);
