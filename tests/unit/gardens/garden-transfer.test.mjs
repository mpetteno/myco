/*
 * The file of a garden as the browser writes and reads it. garden-file-1.json is an export kept
 * from the first version of the format: whatever the app writes later, it must still read it.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const m = await loadModule('tests/unit/gardens/garden-transfer-modules.ts', 'garden-transfer-file');

after(cleanupModules);

const sample = readFileSync(new URL('../../support/fixtures/garden-file-1.json', import.meta.url), 'utf8');

// The sample with a change made to it, as text.
function changed(change) {
  const file = JSON.parse(sample);
  change(file);
  return JSON.stringify(file);
}

const refusedAs = (text, messageKey) => assert.throws(() => m.parseGardenFile(text), { messageKey });

test('a file of the first format is still read whole', () => {
  const file = m.parseGardenFile(sample);
  assert.deepEqual(file, JSON.parse(sample));
  assert.deepEqual(JSON.parse(m.gardenFileText(file)), file);
});

test('the confirmation’s numbers leave out the deleted records the file still carries', () => {
  assert.deepEqual(m.summarizeGardenFile(m.parseGardenFile(sample)), {
    name: 'Kitchen garden',
    exportedAt: '2026-12-24T13:08:38.872+00:00',
    drafts: 4,
    records: 13,
    activities: 15,
    notes: 7,
    photos: 1,
  });
});

test('a file that is no garden, one of a newer Myco and a damaged one are told apart', () => {
  refusedAs('not json', 'gardenTransfer.notGarden');
  refusedAs('null', 'gardenTransfer.notGarden');
  refusedAs('[]', 'gardenTransfer.notGarden');
  refusedAs('{"format":"myco-catalogue","formatVersion":1}', 'gardenTransfer.notGarden');
  refusedAs(
    changed((file) => (file.formatVersion = 4)),
    'gardenTransfer.newer',
  );
  // A newer format may hold anything: it is known by its number alone.
  refusedAs('{"format":"myco-garden","formatVersion":4}', 'gardenTransfer.newer');
  for (const change of [
    (file) => (file.formatVersion = 0),
    (file) => (file.formatVersion = '1'),
    (file) => delete file.records,
    (file) => (file.notes = {}),
    (file) => (file.drafts = [null]),
    (file) => delete file.garden,
    (file) => (file.garden.name = 7),
    (file) => (file.garden.location = null),
    (file) => delete file.exportedAt,
  ])
    refusedAs(changed(change), 'gardenTransfer.damaged');
});

test('a file cut short is damaged, not another kind of file', () => {
  const text = m.gardenFileText(m.parseGardenFile(sample));
  refusedAs(text.slice(0, text.length / 2), 'gardenTransfer.damaged');
});

test('a file must hold every photo its notes name, as a picture storage takes', () => {
  const photo = m.photosOf(JSON.parse(sample))[0];
  for (const change of [
    (file) => delete file.photos,
    (file) => delete file.photos[photo],
    (file) => (file.photos[photo].type = 'image/svg+xml'),
    (file) => (file.photos[photo].data = 'not base64!'),
    (file) => (file.photos[photo].data = ''),
    (file) => (file.photos[photo].data = 'AAAA'.repeat(4_000_000)),
  ])
    refusedAs(changed(change), 'gardenTransfer.damaged');
});

test('the photos of records and activities count, travel and are dropped as those of notes', () => {
  const file = JSON.parse(sample);
  const [ofNote] = m.photosOf(file);
  file.formatVersion = 3;
  file.records[0].photos = ['of-record', 'also-of-record'];
  file.activities[0].photos = ['of-activity'];
  refusedAs(JSON.stringify(file), 'gardenTransfer.damaged');
  for (const id of ['of-record', 'also-of-record', 'of-activity']) file.photos[id] = file.photos[ofNote];
  const read = m.parseGardenFile(JSON.stringify(file));
  assert.deepEqual(m.photosOf(read), [ofNote, 'of-record', 'also-of-record', 'of-activity']);
  assert.equal(m.summarizeGardenFile(read).photos, 4);
  const kept = m.withOnlyPhotos(read, new Set(['of-record']));
  assert.deepEqual(m.photosOf(kept), ['of-record']);
  assert.deepEqual([kept.records[0].photos, kept.activities[0].photos], [['of-record'], []]);
  assert.deepEqual(kept.seedbedEvents, read.seedbedEvents);
});

test('a note whose photo is gone keeps its words', () => {
  const file = JSON.parse(sample);
  const [photo] = m.photosOf(file);
  assert.deepEqual(m.withOnlyPhotos(file, new Set([photo])), file);
  const kept = m.withOnlyPhotos(file, new Set());
  assert.deepEqual(m.photosOf(kept), []);
  assert.deepEqual(
    kept.notes.map((note) => note.body),
    file.notes.map((note) => note.body),
  );
});

const known = (values) => ({
  crops: new Set(values.crops),
  cultivars: new Set(values.cultivars),
  mulches: new Set(values.mulches),
  mixtures: new Set(values.mixtures),
});

test('the entries the catalogue lacks are named once each, in order', () => {
  const file = JSON.parse(sample);
  assert.deepEqual(m.missingEntries(file, known({})), ['Cover', 'Green manure cuttings', 'Leaves', 'Straw', 'Type A']);
  assert.deepEqual(
    m.missingEntries(file, known({ crops: ['type-a'], mulches: ['straw', 'leaves'], mixtures: ['mix'] })),
    ['Green manure cuttings'],
  );
});

test('a cultivar the catalogue lacks is named, and only its crop when that is missing too', () => {
  const crop = {
    id: 'leek',
    name: 'Leek',
    typeVersion: 1,
    cultivarId: 'blue',
    cultivarName: 'Blue leek',
  };
  const rows = { drafts: [{ document: { beds: [{ crop }] } }] };
  assert.deepEqual(m.missingEntries(rows, known({ crops: ['leek'] })), ['Blue leek']);
  assert.deepEqual(m.missingEntries(rows, known({})), ['Leek']);
  assert.deepEqual(m.missingEntries(rows, known({ crops: ['leek'], cultivars: ['blue'] })), []);
});

test('a file is named after its garden and its day, whatever the garden is called', () => {
  assert.equal(m.gardenFileName('Orto di Città', '2026-12-24'), 'myco-garden-orto-di-città-2026-12-24.json');
  assert.equal(m.gardenFileName('../a/b: "c"', '2026-12-24'), 'myco-garden-a-b-c-2026-12-24.json');
  assert.equal(m.gardenFileName('🌱', '2026-12-24'), 'myco-garden-2026-12-24.json');
});

test('bytes come back the same from their text, however many there are', async () => {
  const bytes = Uint8Array.from({ length: 100_000 }, (_, index) => (index * 31) % 256);
  const text = await m.base64Of(new Blob([bytes]));
  assert.ok(m.isBase64(text));
  assert.deepEqual(m.bytesOfBase64(text), bytes);
});
