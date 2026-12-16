/*
 * Each area maps the refusal codes it can meet to its own message. Several tables
 * map the same code, so the architecture check, which accepts a code any table maps,
 * would not notice a row gone from one of them. These tests name each table's rows for
 * the codes that more than one table maps.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const mappers = await loadModule('tests/repository/shared/error-codes-modules.ts', 'error-codes');

after(cleanupModules);

const refusal = (code) => ({ code, message: 'Refused' });

// What a repository throws when the database refuses its request with `code`.
async function refused(code, call) {
  fakeSupabase([{ data: refusal(code), status: 400 }]);
  try {
    await call();
  } catch (error) {
    return error;
  }
  return assert.fail('The request was not refused');
}

// How each area words a refusal: through its mapper or its table of words, or, where the
// table is the repository's own, by asking the repository while the database refuses.
const worded = {
  timeline: (code) => mappers.toDataError(refusal(code), mappers.timelineTexts),
  history: (code) => mappers.toDataError(refusal(code), mappers.historyTexts),
  tasks: (code) => mappers.toDataError(refusal(code), mappers.taskTexts),
  noteError: (code) => mappers.noteError(refusal(code), 'fallback.key'),
  catalogue: (code) => mappers.toDataError(refusal(code), mappers.catalogueTexts),
  mulch: (code) => mappers.toDataError(refusal(code), mappers.mulchTexts),
  products: (code) => mappers.toDataError(refusal(code), mappers.productSaveTexts),
  translations: (code) =>
    refused(code, () =>
      mappers.saveEntryTranslations({ entity: 'crop', entry_id: 'crop-a', source_version: 1 }, [
        { locale: 'it', fields: { name: 'Porro' } },
      ]),
    ),
  transfer: (code) => refused(code, () => mappers.importCatalogue({ format: 'myco-catalogue', tables: {} })),
  gardens: (code) => mappers.toDataError(refusal(code), mappers.gardenTexts),
  gardenDelete: (code) => mappers.toDataError(refusal(code), mappers.gardenDeleteTexts),
  gardenName: (code) => mappers.toDataError(refusal(code), mappers.gardenNameTexts),
  gardenLocation: (code) => mappers.toDataError(refusal(code), mappers.gardenLocationTexts),
  sharing: (code) => mappers.toDataError(refusal(code), mappers.sharingTexts),
};

// The message key an area gives a refusal: some give the error, some the key itself.
const keyOf = async (area, code) => {
  const result = await worded[area](code);
  return typeof result === 'string' ? result : result.messageKey;
};

const cases = {
  timeline: {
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
  history: {
    40001: 'history.conflict',
    42501: 'history.accessRemoved',
    P0002: 'history.accessRemoved',
    P4501: 'seedbed.balanceExceeded',
    P4503: 'history.bedConflict',
    22023: 'history.invalid',
    23514: 'history.invalid',
  },
  tasks: {
    40001: 'calendar.conflict',
    42501: 'calendar.noAccess',
    P0002: 'calendar.noAccess',
    P4503: 'history.bedConflict',
    22023: 'calendar.invalid',
    23514: 'calendar.invalid',
  },
  noteError: { 40001: 'notes.conflict', 42501: 'notes.unavailable' },
  catalogue: {
    40001: 'translation.errorStale',
    42501: 'translation.errorAdmin',
    23505: 'translation.errorDuplicate',
    23514: 'translation.errorFields',
    22003: 'translation.errorFields',
  },
  mulch: {
    42501: 'translation.errorAdmin',
    23505: 'mulch.duplicateMaterial',
    23514: 'mulch.invalidMaterial',
  },
  // Any refusal without words of its own reads as a conflict.
  products: { 23505: 'ground.invalid', 23514: 'ground.invalid', 42501: 'ground.conflict', 40001: 'ground.conflict' },
  translations: {
    40001: 'translation.conflict',
    42501: 'translation.permission',
    22023: 'translation.invalid',
    23514: 'translation.invalid',
    22003: 'translation.invalid',
    '22P02': 'translation.invalid',
  },
  // Any other refusal of a table constraint says the file's data is wrong.
  transfer: {
    42501: 'catalogueTransfer.errorAccess',
    55000: 'catalogueTransfer.errorDisabled',
    22023: 'catalogueTransfer.invalidFile',
    23503: 'catalogueTransfer.errorData',
    57014: 'catalogueTransfer.errorTimeout',
  },
  gardens: { 42501: 'editor.permission', 23514: 'editor.invalidStorage' },
  gardenDelete: { 40001: 'editor.deleteConflict', 42501: 'editor.deleteOwner', 23514: 'editor.invalidStorage' },
  gardenName: { 40001: 'editor.gardenConflict', 42501: 'editor.settingsOwner', P0002: 'editor.gardenGone' },
  gardenLocation: { 40001: 'editor.locationConflict', 42501: 'editor.settingsOwner', P0002: 'editor.gardenGone' },
  sharing: { P0002: 'editor.unknownEmail', 22023: 'editor.ownerEmail', 42501: 'editor.sharingPermission' },
};

for (const [area, codes] of Object.entries(cases))
  test(`${area} gives its own message for the codes other tables also map`, async () => {
    for (const [code, key] of Object.entries(codes)) assert.equal(await keyOf(area, code), key, `${area} ${code}`);
  });

test('a timeline request refused as a duplicate reads as work already planned, not as a lost connection', async () =>
  assert.equal(await keyOf('timeline', '23505'), 'timeline.activityPlanned'));

test('a date after today reads as such in history and in notes', async () => {
  assert.equal(await keyOf('history', 'P4522'), 'timeline.workFutureDate');
  assert.equal(await keyOf('noteError', 'P4522'), 'notes.invalidDate');
});

test('a stale version is a conflict for every area that gives an error', async () => {
  for (const area of ['timeline', 'history', 'tasks', 'catalogue', 'translations', 'transfer'])
    assert.equal((await worded[area]('40001')).kind, 'conflict', area);
});

test('a timeline failure the app raised itself keeps its key; any other error without a code reads as a lost connection', () => {
  const own = mappers.dataError('timeline.plannedActivityChanged');
  const timeline = (problem) => mappers.toDataError(problem, mappers.timelineTexts);
  assert.equal(timeline(own), own);
  const fault = timeline(new TypeError("Cannot read properties of undefined (reading 'id')"));
  assert.equal(fault.messageKey, 'timeline.connection');
  assert.equal(timeline(new Error('Answer lost')).messageKey, 'timeline.connection');
});

test('a catalogue entry removed by someone else reads as removed, apart from one that changed', async () => {
  assert.equal(await keyOf('catalogue', 'P0002'), 'translation.errorRemoved');
  assert.equal(await keyOf('translations', 'P0002'), 'translation.errorRemoved');
});

test('a bed record that overlaps the recorded garden reads as a bed conflict under its own code', async () => {
  for (const area of ['timeline', 'history', 'tasks'])
    assert.equal(await keyOf(area, 'P4503'), 'history.bedConflict', area);
});

test('a note someone deleted reads as deleted', async () =>
  assert.equal(await keyOf('noteError', 'P0002'), 'notes.deleted'));

test('a catalogue transfer that gets no answer reads as a lost connection', async () => {
  fakeSupabase(() => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(mappers.importCatalogue({ format: 'myco-catalogue', tables: {} }), {
    kind: 'offline',
    messageKey: 'catalogueTransfer.errorConnection',
  });
});
