/*
 * Moving a garden: Export garden in Garden settings downloads it as one file, and Import a
 * garden, in the list of gardens and on the screen of a person with none, makes a new garden of
 * a file. The file is read by the real code; what is sent is the stand-in's.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { offline, refusal } from '../../support/stand-ins/fixture.ts';
import {
  act,
  button,
  click,
  day,
  editDraft,
  emulatePhone,
  f,
  garden,
  move,
  open,
  openShell,
  visible,
} from '../../support/ui/workspace.mjs';

const sample = readFileSync(new URL('../../support/fixtures/garden-file-2.json', import.meta.url), 'utf8');
const { createObjectURL, revokeObjectURL } = URL;
const press = window.HTMLAnchorElement.prototype.click;
let downloads;

beforeEach(() => {
  downloads = [];
  let blob;
  URL.createObjectURL = (value) => {
    blob = value;
    return 'blob:garden';
  };
  URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () {
    downloads.push({ name: this.download, blob });
  };
});

afterEach(() => {
  URL.createObjectURL = createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;
  window.HTMLAnchorElement.prototype.click = press;
});

const sheet = () => document.querySelector('dialog[open]');
const heading = () => sheet()?.querySelector('h2')?.textContent;
const gardenButton = (name) => button(`Choose garden. Current garden: ${name}.`);

const lines = (role) =>
  visible(`[role="${role}"]`)
    .map((line) => line.textContent)
    .filter(Boolean);

async function settle() {
  for (let turn = 0; turn < 6; turn++) await act(tick);
}

const file = (text, values) => ({ name: 'myco-garden.json', size: text.length, text: async () => text, ...values });

async function choose(chosen) {
  const input = document.querySelector('input[type=file]');
  assert.ok(input, 'file input');
  Object.defineProperty(input, 'files', { configurable: true, value: [chosen] });
  await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
  await settle();
}

async function openList(options) {
  await open(options);
  await click('Choose garden. Current garden: Garden.');
  await settle();
}

async function openSettings(options) {
  await open(options);
  await click('Garden settings');
}

const changed = (change) => {
  const data = JSON.parse(sample);
  change(data);
  return JSON.stringify(data);
};

test('Export garden downloads the garden, named after it and the day, and says so', async () => {
  await openSettings({ gardenExport: { text: '{"format":"myco-garden"}', photosLeftOut: 0 } });
  await click('Export garden');
  await settle();
  const name = `myco-garden-garden-${day()}.json`;
  assert.deepEqual(f().gardenExports, ['garden-a']);
  assert.deepEqual(
    downloads.map((item) => item.name),
    [name],
  );
  assert.equal(await downloads[0].blob.text(), '{"format":"myco-garden"}');
  assert.ok(lines('status').includes(`Downloaded ${name}.`));
});

test('an editor of a shared garden can export it', async () => {
  await openSettings({ garden: { ...garden, ownerId: 'someone-else' } });
  assert.ok(button('Export garden'));
});

test('photos that could not be found are counted beside the file’s name', async () => {
  await openSettings({ gardenExport: { text: '{}', photosLeftOut: 2 } });
  await click('Export garden');
  await settle();
  assert.match(lines('status').join(' '), /2 photos could not be found and are not in the file\./);
});

test('an export that fails says why and downloads nothing; the next one starts without the message', async () => {
  await openSettings({
    gardenExportWait: () => {
      throw offline;
    },
  });
  await click('Export garden');
  await settle();
  assert.deepEqual(downloads, []);
  assert.deepEqual(lines('alert'), ['Could not connect. Check your connection and try again.']);
  f().gardenExportWait = undefined;
  await click('Export garden');
  await settle();
  assert.deepEqual(lines('alert'), []);
  assert.equal(downloads.length, 1);
});

test('the open draft is saved before the garden is exported', async () => {
  await open();
  await editDraft();
  await move(100);
  await click('Garden settings');
  let written;
  f().gardenExportWait = () => {
    written = f().draftWrites?.length;
  };
  await click('Export garden');
  await settle();
  assert.equal(downloads.length, 1);
  assert.ok(written > 0, 'the move was written before the export was asked for');
});

// The question an import asks, over the list of gardens.
const question = () => [...document.querySelectorAll('dialog[open]')].at(-1);

const inQuestion = (label) =>
  [...question().querySelectorAll('button')].find((item) => item.textContent.trim() === label);

// The sample file chosen in the list of a person whose catalogue has what the file names but two mulches.
async function chooseSample() {
  await openList({ gardens: [garden], catalogueIds: { crops: ['type-a'], mulches: ['straw'], mixtures: ['mix'] } });
  await choose(file(sample));
}

test('Import a garden shows what the file holds before it makes a garden', async () => {
  await chooseSample();
  assert.equal(heading(), 'Your gardens', 'the list is still under the question');
  assert.equal(question().querySelector('h2').textContent, 'Import this garden?');
  assert.match(question().textContent, /This makes a new garden that you own\. Your other gardens do not change\./);
  assert.match(question().textContent, /Kitchen garden/);
  assert.match(question().textContent, /6 drafts, 11 records, 20 activities, 7 notes, 7 photos/);
  assert.match(question().textContent, /Not in this catalogue: Green manure cuttings and Leaves\./);
  assert.equal(f().gardenImports, undefined);
});

test('Import garden, pressed in the question, makes the garden and opens it', async () => {
  await chooseSample();
  await act(async () => inQuestion('Import garden').click());
  await settle();
  assert.deepEqual(
    f().gardenImports.map((item) => item.name),
    ['Kitchen garden'],
  );
  assert.equal(sheet(), null);
  assert.ok(gardenButton('Kitchen garden'), 'the new garden is open');
  assert.deepEqual(
    f().gardens.map((item) => item.name),
    ['Garden', 'Kitchen garden'],
  );
});

// The sample file chosen in the list of gardens, and its question answered with Cancel.
async function importGivenUp() {
  await openList();
  await choose(file(sample));
  await act(async () => inQuestion('Cancel').click());
}

test('Cancel makes no garden', async () => {
  await importGivenUp();
  assert.equal(document.querySelectorAll('dialog[open]').length, 1);
  assert.equal(f().gardenImports, undefined);
});

test('the file of an import given up can be chosen again', async () => {
  await importGivenUp();
  await choose(file(sample));
  assert.ok(inQuestion('Import garden'));
});

test('an import whose answer was lost is sent again as the same garden', async () => {
  let failing = true;
  await openList({
    gardenImportWait: () => {
      if (failing) throw offline;
    },
  });
  await choose(file(sample));
  await act(async () => inQuestion('Import garden').click());
  await settle();
  assert.deepEqual(lines('alert'), ['Could not connect. Check your connection and try again.']);
  failing = false;
  await act(async () => inQuestion('Import garden').click());
  await settle();
  const ids = f().gardenImports.map((item) => item.id);
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1], 'one garden, not two');
  assert.ok(gardenButton('Kitchen garden'));
});

test('a file the database refuses says that it is damaged, and leaves the gardens as they were', async () => {
  await openList({
    gardenImportWait: () => {
      throw refusal('23514');
    },
  });
  await choose(file(sample));
  await act(async () => inQuestion('Import garden').click());
  await settle();
  assert.deepEqual(lines('alert'), ['This file is damaged or was changed. Export the garden again.']);
  assert.equal(f().gardens.length, 1);
});

test('each file that cannot be imported says why, and asks nothing', async () => {
  await openList();
  const unreadable = async () => {
    throw new Error('moved');
  };
  for (const [chosen, message] of [
    [file('not json'), 'This file is not a Myco garden.'],
    [file(changed((data) => delete data.notes)), 'This file is damaged or was changed. Export the garden again.'],
    [
      file(changed((data) => (data.formatVersion = 3))),
      'This file comes from a newer version of Myco. Close Myco, open it again and try once more.',
    ],
    [
      file(changed((data) => (data.formatVersion = 1))),
      'This file is damaged or was changed. Export the garden again.',
    ],
    [file(sample, { size: 300_000_000 }), 'This file is too large to import.'],
    [file(sample, { text: unreadable }), 'This file could not be read. Choose it again.'],
    [
      file(changed((data) => (data.garden.location.regionCode = 'IT-82'))),
      'This garden’s region has no planting calendar here, so it cannot be imported.',
    ],
  ]) {
    await choose(chosen);
    assert.deepEqual(lines('alert'), [message]);
    assert.equal(document.querySelectorAll('dialog[open]').length, 1, message);
  }
  assert.equal(f().gardenImports, undefined);
});

test('a person with no garden imports one from the start screen', async () => {
  await openShell({ gardens: [] });
  await settle();
  // The form for a first garden may be open over the screen.
  if (sheet()) await click('Close');
  await choose(file(sample));
  await act(async () => inQuestion('Import garden').click());
  await settle();
  assert.equal(sheet(), null);
  assert.ok(gardenButton('Kitchen garden'));
});

test('without a planting calendar no import is offered', async () => {
  const regions = ['IT-21', 'IT-23', 'IT-25', 'IT-32', 'IT-34', 'IT-36', 'IT-42', 'IT-45', 'IT-52', 'IT-55'];
  await openList({ uncoveredRegions: [...regions, 'IT-57', 'IT-62'] });
  assert.equal(button('Import a garden'), undefined);
});

test('on a phone, Export garden is in the Garden settings of the recap', async (t) => {
  t.after(emulatePhone());
  await open({ gardenExport: { text: '{"format":"myco-garden"}', photosLeftOut: 0 } });
  await click('Garden settings');
  await click('Export garden');
  await settle();
  const name = `myco-garden-garden-${day()}.json`;
  assert.deepEqual(
    downloads.map((item) => item.name),
    [name],
  );
  assert.ok(lines('status').includes(`Downloaded ${name}.`));
});

test('in Italian, the question counts what the file holds and lists what this catalogue lacks', async () => {
  const catalogueIds = { crops: ['type-a'], mulches: ['straw'], mixtures: ['mix'] };
  await open({ gardens: [garden], catalogueIds, locale: 'it' });
  await click('Scegli orto. Orto attuale: Garden.');
  await settle();
  await choose(file(sample));
  assert.equal(question().querySelector('h2').textContent, 'Importare questo orto?');
  assert.match(question().textContent, /6 bozze, 11 registrazioni, 20 attività, 7 note, 7 foto/);
  assert.match(question().textContent, /Assenti da questo catalogo: Green manure cuttings e Leaves\./);
});
