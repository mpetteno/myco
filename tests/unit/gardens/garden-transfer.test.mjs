/*
 * The file of a garden as the browser writes and reads it. garden-file-2.json is an export of
 * the sample garden (tests/support/fixtures/full-garden.mjs) kept as format 2 wrote it, with a
 * small picture for each photo it names: the app must go on reading it.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const m = await loadModule('tests/unit/gardens/garden-transfer-modules.ts', 'garden-transfer-file');

after(cleanupModules);

const sample = readFileSync(new URL('../../support/fixtures/garden-file-2.json', import.meta.url), 'utf8');

// The sample with a change made to it, as text.
function changed(change) {
  const file = JSON.parse(sample);
  change(file);
  return JSON.stringify(file);
}

const refusedAs = (text, messageKey) => assert.throws(() => m.parseGardenFile(text), { messageKey });

test('the kept file of the format is read whole', () => {
  const file = m.parseGardenFile(sample);
  assert.deepEqual(file, JSON.parse(sample));
  assert.deepEqual(JSON.parse(m.gardenFileText(file)), file);
});

test('the confirmation’s numbers leave out the deleted records the file still carries', () => {
  assert.deepEqual(m.summarizeGardenFile(m.parseGardenFile(sample)), {
    name: 'Kitchen garden',
    exportedAt: '2026-12-29T19:06:56.426+00:00',
    drafts: 6,
    records: 11,
    activities: 20,
    notes: 7,
    photos: 7,
  });
});

test('a file that is no garden, one of a newer Myco and a damaged one are told apart', () => {
  refusedAs('not json', 'gardenTransfer.notGarden');
  refusedAs('null', 'gardenTransfer.notGarden');
  refusedAs('[]', 'gardenTransfer.notGarden');
  refusedAs('{"format":"myco-catalogue","formatVersion":1}', 'gardenTransfer.notGarden');
  refusedAs(
    changed((file) => (file.formatVersion = 3)),
    'gardenTransfer.newer',
  );
  // A newer format may hold anything: it is known by its number alone.
  refusedAs('{"format":"myco-garden","formatVersion":3}', 'gardenTransfer.newer');
  for (const change of [
    (file) => (file.formatVersion = 0),
    // The format before this one wrote the numbers of the areas inside the texts of the work.
    (file) => (file.formatVersion = 1),
    (file) => (file.formatVersion = '2'),
    (file) => delete file.records,
    (file) => delete file.dayPhotos,
    (file) => delete file.careMarks,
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

test('a file must hold every photo it names, as a picture storage takes', () => {
  const photo = m.photosOf(m.parseGardenFile(sample))[0];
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

const photographed = ['notes', 'records', 'activities', 'dayPhotos'];
const named = (file, list) => file[list].flatMap((row) => [row.photo, ...(row.photos ?? [])].filter(Boolean));

test('the photos of notes, records, activities and days count, travel and are dropped alike', () => {
  const read = m.parseGardenFile(sample);
  assert.ok(photographed.every((list) => named(read, list).length > 0, 'the sample has a photo of each kind'));
  const all = photographed.flatMap((list) => named(read, list));
  assert.deepEqual(m.photosOf(read), all);
  assert.equal(m.summarizeGardenFile(read).photos, all.length);
  const [ofRecord] = named(read, 'records');
  const kept = m.withOnlyPhotos(read, new Set([ofRecord]));
  assert.deepEqual(m.photosOf(kept), [ofRecord]);
  assert.deepEqual(named(kept, 'activities'), []);
  assert.deepEqual(named(kept, 'dayPhotos'), []);
  assert.deepEqual(kept.seedbedEvents, read.seedbedEvents);
});

test('a photo that work or a day names and the file does not hold makes the file damaged', () => {
  for (const list of ['records', 'activities', 'dayPhotos'])
    refusedAs(
      changed((file) => file[list][0].photos.push('not-in-the-file')),
      'gardenTransfer.damaged',
    );
});

test('a note whose photo is gone keeps its words', () => {
  const file = m.parseGardenFile(sample);
  assert.deepEqual(m.withOnlyPhotos(file, new Set(m.photosOf(file))), file);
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
