/*
 * One table of what each area says for a failure. A lost connection, a change someone else made
 * and an answer the app does not know read the same everywhere, in the one text of the kind;
 * an area's own table says more only where the row here names another key: who may do it, what
 * to check, where to go back to. Several tables word the same code, so the architecture check,
 * which accepts a code any table words, would not notice a row gone from one of them.
 * See docs/database.md, "Error codes".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const m = await loadModule('tests/repository/shared/error-codes-modules.ts', 'error-codes');

after(cleanupModules);

// A network failure, as the Supabase client reports it.
const noAnswer = { message: 'TypeError: Failed to fetch', code: '' };

const failure = (problem) => (problem === 'no answer' ? noAnswer : { code: problem, message: 'Refused' });

// What a repository throws when its request fails with `problem`.
async function thrownBy(problem, call) {
  fakeSupabase(
    problem === 'no answer'
      ? () => {
          throw new TypeError('Failed to fetch');
        }
      : [{ data: failure(problem), status: 400 }],
  );
  try {
    await call();
  } catch (error) {
    return error;
  }
  return assert.fail('The request did not fail');
}

const wordedBy = (texts) => (problem) => m.toDataError(failure(problem), texts);

// How each area words a failure: by its table of words, or, where the table is the repository's
// own, by asking the repository while the request fails.
const areas = {
  activity: wordedBy(m.activityTexts),
  draftSave: wordedBy(m.draftSaveTexts),
  record: wordedBy(m.recordTexts),
  activities: wordedBy(m.activityListTexts),
  calendarFeed: wordedBy(m.calendarSyncTexts),
  noteLoad: wordedBy(m.noteLoadTexts),
  noteSave: wordedBy(m.noteSaveTexts),
  noteDelete: wordedBy(m.noteDeleteTexts),
  fillLoad: wordedBy(m.fillLoadTexts),
  fillSave: wordedBy(m.fillSaveTexts),
  gardens: wordedBy(m.gardenTexts),
  gardenDelete: wordedBy(m.gardenDeleteTexts),
  gardenSettings: wordedBy(m.gardenSettingsTexts),
  gardenExport: wordedBy(m.gardenExportTexts),
  gardenImport: wordedBy(m.gardenImportTexts),
  sharing: wordedBy(m.sharingTexts),
  account: wordedBy(m.authTexts),
  catalogue: wordedBy(m.catalogueTexts),
  mulch: wordedBy(m.mulchTexts),
  products: wordedBy(m.productSaveTexts),
  removal: wordedBy(m.removalTexts('crop')),
  translations: (problem) =>
    thrownBy(problem, () =>
      m.saveEntryTranslations({ entity: 'crop', entry_id: 'crop-a', source_version: 1 }, [
        { locale: 'it', fields: { name: 'Porro' } },
      ]),
    ),
  transfer: (problem) => thrownBy(problem, () => m.importCatalogue({ format: 'myco-catalogue', tables: {} })),
};

// The one text of each kind. XX000 is a code the app has no name for.
const everywhere = { 'no answer': 'error.offline', 40001: 'error.conflict', XX000: 'error.unknown' };

const accessRemoved = { 42501: 'error.accessRemoved', P0002: 'error.accessRemoved' };

// What each area says: the one text of the kind, and below it what the area's table says more.
const expected = {
  activity: {
    ...everywhere,
    ...accessRemoved,
    23505: 'activity.alreadyPlanned',
    P4501: 'seedbed.balanceExceeded',
    P4503: 'record.bedConflict',
    22023: 'activity.invalidDraft',
    23514: 'activity.invalidDraft',
    22003: 'activity.invalidDraft',
    '22P02': 'activity.invalidDraft',
  },
  // What the person typed is still on screen.
  draftSave: { ...everywhere, ...accessRemoved, 'no answer': 'error.offlineEditsKept' },
  record: {
    ...everywhere,
    ...accessRemoved,
    P4501: 'seedbed.balanceExceeded',
    P4503: 'record.bedConflict',
    P4522: 'activity.futureDate',
    22023: 'record.invalid',
    23514: 'record.invalid',
  },
  activities: {
    ...everywhere,
    ...accessRemoved,
    P4503: 'record.bedConflict',
    22023: 'activity.invalidDetails',
    23514: 'activity.invalidDetails',
  },
  // The feed changed since it was loaded, which the sheet reads again; any other refusal says what did not work.
  calendarFeed: {
    ...everywhere,
    40001: 'calendarSync.changed',
    42501: 'error.accessRemoved',
    P0002: 'calendarSync.error',
    XX000: 'calendarSync.error',
    22023: 'calendarSync.error',
  },
  // A changed or deleted note says where to go back to; an answer without words says what did not work.
  noteLoad: { ...everywhere, 40001: 'notes.conflict', 42501: 'error.accessRemoved', XX000: 'notes.loadFailed' },
  noteSave: {
    ...everywhere,
    40001: 'notes.conflict',
    42501: 'error.accessRemoved',
    P0002: 'notes.deleted',
    P4522: 'notes.invalidDate',
    P4630: 'notes.targetUnavailable',
    P4631: 'photo.expired',
    XX000: 'notes.saveFailed',
    22023: 'notes.saveFailed',
  },
  noteDelete: { ...everywhere, 40001: 'notes.conflict', P0002: 'notes.deleted', XX000: 'notes.deleteFailed' },
  fillLoad: { ...everywhere, XX000: 'composter.loadFailed', 42501: 'composter.loadFailed' },
  fillSave: { ...everywhere, XX000: 'composter.saveFailed', 22023: 'composter.saveFailed' },
  gardens: { ...everywhere, 42501: 'error.accessRemoved', 23514: 'editor.invalidStorage' },
  // Who may do it.
  gardenDelete: { ...everywhere, 42501: 'editor.deleteOwner', 23514: 'editor.invalidStorage' },
  gardenSettings: { ...everywhere, 42501: 'editor.settingsOwner', P0002: 'editor.gardenGone' },
  // An editor who was removed meanwhile, and a garden that takes too long to read.
  gardenExport: { ...everywhere, 42501: 'error.accessRemoved', 57014: 'gardenTransfer.exportTooLarge' },
  // The browser checked the file first, so rows the database refuses were changed by hand.
  gardenImport: {
    ...everywhere,
    22023: 'gardenTransfer.damaged',
    23514: 'gardenTransfer.damaged',
    22001: 'gardenTransfer.damaged',
    22007: 'gardenTransfer.damaged',
    22008: 'gardenTransfer.damaged',
    '22P02': 'gardenTransfer.damaged',
    23502: 'gardenTransfer.damaged',
    23503: 'gardenTransfer.damaged',
    23505: 'gardenTransfer.damaged',
    P4522: 'gardenTransfer.damaged',
    42501: 'error.unknown',
    57014: 'gardenTransfer.tooLarge',
    P4631: 'gardenTransfer.photosExpired',
  },
  sharing: {
    ...everywhere,
    P0002: 'editor.unknownEmail',
    22023: 'editor.ownerEmail',
    42501: 'editor.sharingPermission',
  },
  // No one else edits an account: its service asks for another try.
  account: {
    ...everywhere,
    40001: 'error.unknown',
    invalid_credentials: 'auth.credentials',
    same_password: 'auth.samePassword',
    reauthentication_needed: 'auth.signInTooOld',
  },
  catalogue: {
    ...everywhere,
    42501: 'catalogue.errorAdmin',
    P0002: 'catalogue.errorRemoved',
    23505: 'catalogue.errorDuplicate',
    23514: 'catalogue.errorFields',
    22003: 'catalogue.errorFields',
  },
  mulch: {
    ...everywhere,
    42501: 'catalogue.errorAdmin',
    23505: 'mulch.duplicateMaterial',
    23514: 'mulch.invalidMaterial',
  },
  // A save no row answers, or a changed row: the entry changed or may no longer be edited.
  products: {
    ...everywhere,
    40001: 'catalogue.saveConflict',
    42501: 'catalogue.errorAdmin',
    23505: 'product.invalid',
    23514: 'product.invalid',
  },
  removal: { ...everywhere, 42501: 'catalogue.removalAdminOnly', 23503: 'catalogue.cropInUse' },
  translations: {
    ...everywhere,
    42501: 'translation.permission',
    P0002: 'catalogue.errorRemoved',
    22023: 'translation.invalid',
    23514: 'translation.invalid',
    22003: 'translation.invalid',
    '22P02': 'translation.invalid',
  },
  // Any other refusal of a table constraint says the file's data is wrong.
  transfer: {
    ...everywhere,
    42501: 'catalogueTransfer.errorAccess',
    55000: 'catalogueTransfer.errorDisabled',
    22023: 'catalogueTransfer.invalidFile',
    23503: 'catalogueTransfer.errorData',
    57014: 'catalogueTransfer.errorTimeout',
  },
};

test('every area is in the table', () => assert.deepEqual(Object.keys(expected), Object.keys(areas)));

for (const [area, rows] of Object.entries(expected))
  test(`${area}: each failure reads as the table says`, async () => {
    for (const [problem, key] of Object.entries(rows))
      assert.equal((await areas[area](problem)).messageKey, key, `${area}, ${problem}`);
  });

test('no answer is offline and a stale version is a conflict, in every area', async () => {
  for (const [area, worded] of Object.entries(areas)) {
    assert.equal((await worded('no answer')).kind, 'offline', area);
    assert.equal((await worded('40001')).kind, 'conflict', area);
  }
});

test('a failure the app raised itself keeps its key; any other error without a code reads as a lost connection', () => {
  const own = m.dataError('planning.plannedActivityChanged');
  const activityFailure = (problem) => m.toDataError(problem, m.activityTexts);
  assert.equal(activityFailure(own), own);
  const fault = activityFailure(new TypeError("Cannot read properties of undefined (reading 'id')"));
  assert.equal(fault.messageKey, 'error.offline');
  assert.equal(activityFailure(new Error('Answer lost')).messageKey, 'error.offline');
});

test('a layout refused for a composter names the bed and the composter; without their names the text is the general one', () => {
  const refused = (details) => m.toDataError({ code: 'P4511', message: 'Refused', details }, m.activityTexts);
  const named = refused(JSON.stringify({ bed: 'Herbs', composter: 'Composter' }));
  assert.equal(
    m.errorText(named, m.english),
    '“Herbs” would overlap the composter “Composter”. Move the composter in a draft and record that first.',
  );
  assert.equal(named.refusal, 'activityGeometry');
  for (const details of [undefined, null, '', 'activity 2', '{}', '{"bed":"Herbs"}', 'null'])
    assert.equal(refused(details).messageKey, 'activity.invalidLayout', String(details));
});

test('work that later work depends on names it and its day, in the reader’s language', () => {
  const refused = (details) => m.toDataError({ code: 'P4527', message: 'Refused', details }, m.activityTexts);
  const named = refused(JSON.stringify({ title: 'Harvest', date: '2026-05-15' }));
  assert.equal(named.refusal, 'laterWorkDepends');
  assert.equal(m.errorText(named, m.english), 'Later work depends on this: first take away “Harvest” (May 15, 2026).');
  for (const details of [undefined, '', '{}', '{"title":"Harvest"}'])
    assert.equal(refused(details).messageKey, 'activity.undoLaterWork', String(details));
});
