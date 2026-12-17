/*
 * The checked column readers of src/shared/supabase/rows.ts: a value the database did not send,
 * or sent in another shape, fails by the column's name where it used to become the text
 * 'undefined' or a wrong type.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

let loaded;
const readers = () => (loaded ??= loadModule('src/shared/supabase/rows.ts', 'row-readers'));
after(cleanupModules);

// The app's error for data it cannot read, naming the column.
const unreadable = (column) => (error) =>
  error.name === 'DataError' && error.kind === 'unknown' && error.message.includes(column);

test('a missing column fails and the failure names the column', async () => {
  const { text, integer } = await readers();
  assert.equal(text({ title: 'Sow' }, 'title'), 'Sow');
  assert.throws(() => text({ id: 'a' }, 'title'), unreadable('title'));
  assert.throws(() => integer({ id: 'a' }, 'version'), unreadable('version'));
});

test('a value of another type is not turned into text', async () => {
  const { text } = await readers();
  assert.throws(() => text({ title: 7 }, 'title'), unreadable('title'));
  assert.throws(() => text({ title: null }, 'title'), unreadable('title'));
});

test('an optional text is absent when the column is null or was not read', async () => {
  const { optionalText } = await readers();
  assert.equal(optionalText({ bed_id: 'bed-a' }, 'bed_id'), 'bed-a');
  assert.equal(optionalText({ bed_id: null }, 'bed_id'), undefined);
  assert.equal(optionalText({}, 'bed_id'), undefined);
  assert.throws(() => optionalText({ bed_id: 4 }, 'bed_id'), unreadable('bed_id'));
});

test('an integer is a whole number, not text and not a fraction', async () => {
  const { integer } = await readers();
  assert.equal(integer({ version: 3 }, 'version'), 3);
  assert.throws(() => integer({ version: 1.5 }, 'version'), unreadable('version'));
  assert.throws(() => integer({ version: '3' }, 'version'), unreadable('version'));
});

test('a guarded value passes its guard or fails by the column name', async () => {
  const { checked } = await readers();
  const isKind = (value) => value === 'layout' || value === 'bed';
  assert.equal(checked({ kind: 'bed' }, 'kind', isKind), 'bed');
  assert.throws(() => checked({ kind: 'other' }, 'kind', isKind), unreadable('kind'));
});

test('an answer that is not a row, or not a list of rows, is refused', async () => {
  const { rowOf, rowsOf } = await readers();
  assert.deepEqual(rowOf({ id: 'a' }), { id: 'a' });
  assert.deepEqual(rowsOf([{ id: 'a' }]), [{ id: 'a' }]);
  assert.deepEqual(rowsOf(null), []);
  assert.throws(
    () => rowOf('text'),
    (error) => error.name === 'DataError' && error.kind === 'unknown',
  );
  assert.throws(
    () => rowsOf([{ id: 'a' }, 4]),
    (error) => error.name === 'DataError' && error.kind === 'unknown',
  );
});

test(
  'a number is any finite number, not text',
  { todo: 'red: the catalogue reads its rows through the checked readers (Stage 6)' },
  async () => {
    const { number } = await readers();
    assert.equal(number({ depth_cm: 2.5 }, 'depth_cm'), 2.5);
    assert.throws(() => number({ depth_cm: '2.5' }, 'depth_cm'), unreadable('depth_cm'));
    assert.throws(() => number({ depth_cm: Number.NaN }, 'depth_cm'), unreadable('depth_cm'));
    assert.throws(() => number({}, 'depth_cm'), unreadable('depth_cm'));
  },
);

test(
  'a yes or no is a boolean, not text',
  { todo: 'red: the catalogue reads its rows through the checked readers (Stage 6)' },
  async () => {
    const { boolean } = await readers();
    assert.equal(boolean({ monthly_feed: false }, 'monthly_feed'), false);
    assert.throws(() => boolean({ monthly_feed: 'false' }, 'monthly_feed'), unreadable('monthly_feed'));
    assert.throws(() => boolean({ monthly_feed: null }, 'monthly_feed'), unreadable('monthly_feed'));
  },
);

test(
  'a nullable column is null when the database sends null, and is read otherwise',
  { todo: 'red: the catalogue reads its rows through the checked readers (Stage 6)' },
  async () => {
    const { nullable, number, text } = await readers();
    assert.equal(nullable({ cultivar_id: null }, 'cultivar_id', text), null);
    assert.equal(nullable({ cultivar_id: 'cultivar-a' }, 'cultivar_id', text), 'cultivar-a');
    assert.equal(nullable({ row_spacing_cm: 30 }, 'row_spacing_cm', number), 30);
    assert.throws(() => nullable({ row_spacing_cm: '30' }, 'row_spacing_cm', number), unreadable('row_spacing_cm'));
    // A column the select list forgot is not null: it fails.
    assert.throws(() => nullable({}, 'cultivar_id', text), unreadable('cultivar_id'));
  },
);
