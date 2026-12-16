/*
 * The one error every failure becomes (src/shared/errors/dataError.ts): toDataError gives a
 * failure of the Supabase client its kind and, from the caller's table, its words; errorText
 * gives the text a person reads for anything that was thrown.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { DataError, dataError, dataErrorOfKind, errorText, otherwise, toDataError, validationError } = await loadModule(
  'src/shared/errors/dataError.ts',
  'data-error',
);

after(cleanupModules);

// A translator that shows what it was asked for.
const t = (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key);

test('each database code gives its kind, and a code without a name is unknown', () => {
  const kinds = {
    42501: 'denied',
    40001: 'conflict',
    P0002: 'gone',
    22023: 'invalid',
    23514: 'invalid',
    22003: 'invalid',
    22001: 'invalid',
    '22P02': 'invalid',
    23505: 'refused',
    23503: 'refused',
    55000: 'refused',
    57014: 'refused',
    P4510: 'refused',
    P4631: 'refused',
    PGRST301: 'unknown',
    23502: 'unknown',
  };
  for (const [code, kind] of Object.entries(kinds))
    assert.equal(toDataError({ code, message: 'Refused' }).kind, kind, code);
  assert.equal(toDataError({ code: 'P4510' }).refusal, 'activityPrerequisite');
  assert.equal(toDataError({ code: 'PGRST301' }).refusal, undefined);
});

test('the four shapes of "no answer" are offline, and so is an error without a code', () => {
  const shapes = {
    'a table read or a database function': { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' },
    'an Edge Function': Object.assign(new Error('Failed to send a request to the Edge Function'), {
      name: 'FunctionsFetchError',
    }),
    storage: Object.assign(new Error('Failed to fetch'), { name: 'StorageUnknownError', status: undefined }),
    'the account service': Object.assign(new Error('Failed to fetch'), {
      name: 'AuthRetryableFetchError',
      status: 0,
      code: undefined,
    }),
    'a plain error': new Error('Fixture: thrown by a stand-in'),
  };
  for (const [name, problem] of Object.entries(shapes)) assert.equal(toDataError(problem).kind, 'offline', name);
});

test('an HTTP status without a code gives its kind', () => {
  const fromFunction = (status) =>
    Object.assign(new Error('Edge Function returned a non-2xx status code'), {
      name: 'FunctionsHttpError',
      context: { status },
    });
  const kinds = { 400: 'invalid', 401: 'denied', 403: 'denied', 404: 'gone', 409: 'conflict', 503: 'unknown' };
  for (const [status, kind] of Object.entries(kinds))
    assert.equal(toDataError(fromFunction(Number(status))).kind, kind, status);
  // Storage answers 400 and says what it meant in `statusCode`.
  const storage = Object.assign(new Error('new row violates'), {
    name: 'StorageApiError',
    status: 400,
    statusCode: '403',
  });
  assert.equal(toDataError(storage).kind, 'denied');
  const account = Object.assign(new Error('HTTP 503'), { name: 'AuthRetryableFetchError', status: 503 });
  assert.equal(toDataError(account).kind, 'unknown');
});

test('a DataError passes through unchanged', () => {
  const error = dataError('calendar.selectionStale');
  assert.equal(toDataError(error), error);
  assert.equal(toDataError(error, { offline: 'error.offlineEditsKept' }), error);
});

test('the caller’s table words a failure by its code, else by its kind', () => {
  const texts = {
    P0002: 'editor.unknownEmail',
    invalid_credentials: 'auth.credentials',
    conflict: 'notes.conflict',
    offline: 'error.offlineEditsKept',
  };
  const unknownEmail = toDataError({ code: 'P0002', message: 'No account' }, texts);
  assert.ok(unknownEmail instanceof DataError);
  assert.deepEqual([unknownEmail.kind, unknownEmail.messageKey], ['gone', 'editor.unknownEmail']);
  assert.match(unknownEmail.message, /^No confirmed account uses this email/, 'the message is the English text');
  assert.equal(toDataError({ code: '40001' }, texts).messageKey, 'notes.conflict');
  assert.equal(toDataError({ code: '' }, texts).messageKey, 'error.offlineEditsKept');
  // A code the app has no name for is a refusal once the call has words for it.
  const credentials = toDataError({ code: 'invalid_credentials', status: 400 }, texts);
  assert.deepEqual([credentials.kind, credentials.messageKey], ['refused', 'auth.credentials']);
});

test('a failure the table has no words for reads as the one text of its kind', () => {
  const texts = { 42501: 'editor.settingsOwner' };
  assert.equal(toDataError({ code: '' }, texts).messageKey, 'error.offline');
  assert.equal(toDataError({ code: '40001' }, texts).messageKey, 'error.conflict');
  assert.equal(toDataError({ code: '40001' }).messageKey, 'error.conflict', 'without a table too');
  // Only a lost connection and someone else’s change have a text of their own.
  for (const code of ['P0002', 'PGRST301', '57014', 'XX000'])
    assert.equal(toDataError({ code }, texts).messageKey, 'error.unknown', code);
  assert.equal(toDataError({ code: 'P0002' }, texts).kind, 'gone', 'the kind stays what the code says');
  assert.equal(dataErrorOfKind('conflict').messageKey, 'error.conflict');
  assert.equal(dataErrorOfKind('gone', { gone: 'error.accessRemoved' }).messageKey, 'error.accessRemoved');
});

test('otherwise words what is neither a lost connection nor a conflict, and later rows say more', () => {
  const texts = { ...otherwise('notes.saveFailed'), 42501: 'error.accessRemoved' };
  assert.equal(toDataError({ code: 'XX000' }, texts).messageKey, 'notes.saveFailed');
  assert.equal(toDataError({ code: 'P0002' }, texts).messageKey, 'notes.saveFailed');
  assert.equal(toDataError({ code: '42501' }, texts).messageKey, 'error.accessRemoved');
  assert.equal(toDataError({ code: '' }, texts).messageKey, 'error.offline');
  assert.equal(toDataError({ code: '40001' }, texts).messageKey, 'error.conflict');
});

test('the app’s own refusal carries its key, its values and its kind', () => {
  const refused = dataError('planting.validation.minimum', { values: { minimum: 30 } });
  assert.ok(refused instanceof DataError && refused instanceof Error);
  assert.deepEqual(
    [refused.kind, refused.messageKey, refused.values],
    ['refused', 'planting.validation.minimum', { minimum: 30 }],
  );
  assert.match(refused.message, /30/, 'the message is the English text, for logs');
  assert.equal(dataError('catalogue.saveConflict', { kind: 'conflict' }).kind, 'conflict');
});

test('a check worded with a translator becomes an invalid error with the key that worded it', () => {
  assert.equal(
    validationError(() => null),
    null,
  );
  const error = validationError((translate) => translate('planting.validation.minimum', { minimum: 30 }));
  assert.deepEqual(
    [error.kind, error.messageKey, error.values],
    ['invalid', 'planting.validation.minimum', { minimum: 30 }],
  );
});

test('errorText words anything that was thrown', () => {
  assert.equal(
    errorText(dataError('planting.validation.minimum', { values: { minimum: 30 } }), t),
    'planting.validation.minimum {"minimum":30}',
  );
  assert.equal(errorText(toDataError({ code: '42501' }, { 42501: 'editor.settingsOwner' }), t), 'editor.settingsOwner');
  // Stage 2's rule: what is not the app's error and has no code reads as a lost connection.
  assert.equal(errorText(new Error('Fixture: a fault in a hook'), t), 'error.offline');
  assert.equal(errorText({ message: 'TypeError: Failed to fetch', code: '' }, t), 'error.offline');
  assert.equal(errorText(undefined, t), 'error.offline');
});
