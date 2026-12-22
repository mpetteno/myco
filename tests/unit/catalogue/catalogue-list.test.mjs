/*
 * What a catalogue list shows of its entries: those a search finds, in the shown name or in the
 * other texts of an entry, in the reader's language and in the order of the shown names; and the
 * entries before and after the one open, in the order it was opened from.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

after(cleanupModules);

// The helpers' module, built by the tests that use it.
const catalogueList = () => loadModule('src/features/catalogue/utils/catalogueList.ts', 'catalogue-list');

const entries = [
  { id: 'chard', name: 'Chard', shown: 'Bietola', notes: 'Cut and come again' },
  { id: 'beet', name: 'Beet', shown: 'Barbabietola', notes: '' },
  { id: 'endive', name: 'Endive', shown: 'Èndivia', notes: null },
  { id: 'bean', name: 'Bean', shown: 'Fagiolo', notes: '' },
];

// The search of `entries` as the lists make it: sorted by the shown name, reading the stored name,
// the shown name and the notes.
const search = (text, locale = 'it') => ({
  search: text,
  locale,
  name: (entry) => entry.shown,
  texts: (entry) => [entry.name, entry.shown, entry.notes],
});

test('a search finds the shown name and the other texts, whatever their case and the spaces around it', async () => {
  const { searchEntries } = await catalogueList();
  assert.deepEqual(
    searchEntries(entries, search('  BIETOLA ')).map((entry) => entry.id),
    ['beet', 'chard'],
  );
  assert.deepEqual(
    searchEntries(entries, search('come again')).map((entry) => entry.id),
    ['chard'],
    'a note',
  );
  assert.deepEqual(
    searchEntries(entries, search('endive')).map((entry) => entry.id),
    ['endive'],
    'the stored name',
  );
  assert.deepEqual(searchEntries(entries, search('kale')), []);
});

const acrossTexts = {
  todo: 'red: a search runs from one text into the next, as the lists searched before (Stage 6zk)',
};

test('a search may run from one text into the next, in the order the list gives them', acrossTexts, async () => {
  const { searchEntries } = await catalogueList();
  assert.deepEqual(
    searchEntries(entries, search('chard bietola')).map((entry) => entry.id),
    ['chard'],
    'the stored name, then the shown one',
  );
  assert.deepEqual(
    searchEntries(entries, search('bietola cut')).map((entry) => entry.id),
    ['chard'],
    'the shown name, then the notes',
  );
  assert.deepEqual(searchEntries(entries, search('bietola chard')), [], 'not in another order');
});

test('an empty search keeps every entry, in the order of the shown names in the reader’s language', async () => {
  const { searchEntries } = await catalogueList();
  assert.deepEqual(
    searchEntries(entries, search('')).map((entry) => entry.shown),
    ['Barbabietola', 'Bietola', 'Èndivia', 'Fagiolo'],
    'by the shown names, an accented letter beside its own: not by the stored names, nor by code points',
  );
  assert.equal(entries[0].id, 'chard', 'the list given is left as it was');
});

test('the entries beside the open one follow the order it was opened from', async () => {
  const { entriesBeside } = await catalogueList();
  const sequence = ['beet', 'chard', 'endive'];
  const [chard, beet, endive] = entries;
  assert.deepEqual(entriesBeside({ current: chard, sequence, key: 'chard' }, entries), {
    previous: beet,
    next: endive,
  });
  assert.deepEqual(entriesBeside({ current: beet, sequence, key: 'beet' }, entries), {
    previous: undefined,
    next: chard,
  });
  assert.deepEqual(entriesBeside({ current: endive, sequence, key: 'endive' }, entries), {
    previous: chard,
    next: undefined,
  });
});

test('a new entry, or one no longer in the list it was opened from, has none beside it', async () => {
  const { entriesBeside } = await catalogueList();
  const [chard] = entries;
  assert.deepEqual(entriesBeside({ current: undefined, sequence: ['chard'], key: 'new' }, entries), {
    previous: undefined,
    next: undefined,
  });
  assert.deepEqual(entriesBeside({ current: chard, sequence: ['beet'], key: 'chard' }, entries), {
    previous: undefined,
    next: undefined,
  });
});
