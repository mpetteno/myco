/*
 * A bed's name in the editor of a draft, where the workspace says which beds are recorded: what
 * the bed's settings and the tool beside the garden map do while the recorded garden is still
 * being read and when it could not be read, and the rename on a phone. The rename itself is tested in
 * tests/ui/garden-workspace/rename-bed-in-draft.test.mjs.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  addDays,
  button,
  change,
  click,
  day,
  currentForm,
  draft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  record,
  startAt,
  submit,
} from '../../support/ui/workspace.mjs';

const recorded = () => record('current', addDays(day(), -1));
const draftBed = () => f().drafts[0].document.beds[0];
const nameField = () => document.getElementById('bed-name');

const settings = () => nameField().closest('form');
const unread = /The name can be changed once the recorded garden has loaded\./;
const unreadable = /The name cannot be changed: the recorded garden could not be loaded\./;
const lost = () => Promise.reject(Error('Could not load'));

// The draft's recorded bed chosen on the garden map at the draft's own address, as after a reload
// of the page; `reads` says how the garden's work and its latest record are read.
async function chooseBed(reads) {
  startAt('/g/garden-a/drafts/draft-a');
  await open({ drafts: [draft('draft-a', 'Spring')], records: [recorded()], ...reads });
  if (button('Back to garden')) await click('Back to garden');
  await click('Select fixture bed');
}

// That bed open on its settings.
async function openSettings(reads) {
  await chooseBed(reads);
  await click('Edit bed');
  await click('Settings');
}

// The bed chosen, or its settings, with the read of the garden's work held; the test goes on in
// `then`, and the read is let go after it.
async function withWorkHeld(then, reach = openSettings) {
  let answer;
  const held = new Promise((resolve) => {
    answer = resolve;
  });
  const release = () => act(async () => answer());
  try {
    await reach({ timelineLoad: () => held });
    await then(release);
  } finally {
    await release();
  }
}

// What the tool beside the garden map says of itself beyond its name.
const renameReason = (name = 'Rename bed') =>
  document.getElementById(button(name).getAttribute('aria-describedby'))?.textContent;

test('while the recorded garden is still being read, the name in a bed’s settings cannot be changed, and the settings say why', async () => {
  await withWorkHeld(async () => {
    assert.equal(nameField().disabled, true);
    assert.match(settings().textContent, unread);
  });
});

test('a size saved while the recorded garden is still being read is saved with the name the bed has', async () => {
  await withWorkHeld(async () => {
    const { name, widthCm } = garden.beds[0];
    await change(document.getElementById('bed-width'), String(widthCm + 5));
    await click('Save bed');
    assert.deepEqual([draftBed().name, draftBed().widthCm], [name, widthCm + 5]);
    assert.match(settings().textContent, unread);
    assert.doesNotMatch(document.body.textContent, /Could not connect/);
  });
});

test('once the recorded garden is read, the name in the settings can be changed and goes everywhere', async () => {
  await withWorkHeld(async (release) => {
    assert.equal(nameField().disabled, true);
    await release();
    assert.equal(nameField().disabled, false);
    assert.doesNotMatch(settings().textContent, unread);
    await change(nameField(), 'Salad bed');
    await click('Save bed');
    assert.equal(draftBed().name, 'Salad bed');
    assert.equal(f().records[0].scene.beds[0].name, 'Salad bed');
  });
});

test('when the garden’s work could not be read, the name in a bed’s settings cannot be changed, and the settings say that the recorded garden could not be loaded', async () => {
  await openSettings({ timelineLoad: lost });
  assert.equal(nameField().disabled, true);
  assert.match(settings().textContent, unreadable);
  assert.doesNotMatch(settings().textContent, unread);
});

test('when the latest record could not be read, the settings of a bed say that the recorded garden could not be loaded', async () => {
  await openSettings({ historyLoad: lost });
  assert.equal(nameField().disabled, true);
  assert.match(settings().textContent, unreadable);
  assert.doesNotMatch(settings().textContent, unread);
});

test('a size saved when the recorded garden could not be read is saved with the name the bed has', async () => {
  await openSettings({ timelineLoad: lost });
  const { name, widthCm } = garden.beds[0];
  await change(document.getElementById('bed-width'), String(widthCm + 5));
  await click('Save bed');
  assert.deepEqual([draftBed().name, draftBed().widthCm], [name, widthCm + 5]);
});

test('in Italian the settings of a bed say that the recorded garden could not be loaded', async () => {
  startAt('/g/garden-a/drafts/draft-a');
  await open({ drafts: [draft('draft-a', 'Spring')], records: [recorded()], locale: 'it', timelineLoad: lost });
  if (button('Torna all’orto')) await click('Torna all’orto');
  await click('Select fixture bed');
  await click('Modifica proda');
  await click('Impostazioni');
  assert.match(
    settings().textContent,
    /Il nome non si può cambiare: non è stato possibile caricare l’orto registrato\./,
  );
});

test('while the recorded garden is still being read, Rename bed beside the garden map is off and says why, and is on once it is read', async () => {
  await withWorkHeld(async (release) => {
    assert.equal(button('Rename bed').disabled, true);
    assert.match(renameReason(), unread);
    await release();
    assert.equal(button('Rename bed').disabled, false);
    assert.equal(renameReason(), undefined);
  }, chooseBed);
});

test('when the garden’s work could not be read, Rename bed beside the garden map is off and says that the recorded garden could not be loaded', async () => {
  await chooseBed({ timelineLoad: lost });
  assert.equal(button('Rename bed').disabled, true);
  assert.match(renameReason(), unreadable);
});

test('when the latest record could not be read, Rename bed beside the garden map says that the recorded garden could not be loaded', async () => {
  await chooseBed({ historyLoad: lost });
  assert.equal(button('Rename bed').disabled, true);
  assert.match(renameReason(), unreadable);
});

test('in Italian Rename bed beside the garden map says that the recorded garden could not be loaded', async () => {
  startAt('/g/garden-a/drafts/draft-a');
  await open({ drafts: [draft('draft-a', 'Spring')], records: [recorded()], locale: 'it', timelineLoad: lost });
  if (button('Torna all’orto')) await click('Torna all’orto');
  await click('Select fixture bed');
  assert.equal(
    renameReason('Rinomina proda'),
    'Il nome non si può cambiare: non è stato possibile caricare l’orto registrato.',
  );
});

// A phone's way to the garden map of the draft, with its bed chosen: `drafts` and `goTo` are the
// buttons that lead there, in the page's language.
async function chooseBedOnPhone(t, options, [drafts, goTo] = ['Drafts', 'Go to draft']) {
  t.after(emulatePhone());
  await open({ drafts: [draft('draft-a', 'Spring')], ...options });
  await click(drafts);
  await click(goTo);
  await click('Select fixture bed');
}

test('on a phone a recorded bed is renamed from the tools beside the garden map, and takes the name everywhere', async (t) => {
  await chooseBedOnPhone(t, { records: [recorded()] });
  await click('Rename bed');
  assert.match(currentForm().textContent, /on every day, in your drafts and in planned work/);
  await change(field('Name'), 'Salad bed');
  await submit();
  assert.equal(currentForm(), undefined, 'the dialog closes once the name is saved');
  assert.equal(draftBed().name, 'Salad bed');
  assert.equal(f().records[0].scene.beds[0].name, 'Salad bed');
});

test('on a phone a bed only the draft has is renamed there, in Italian too', async (t) => {
  await chooseBedOnPhone(t, { records: [], locale: 'it' }, ['Bozze', 'Vai alla bozza']);
  await click('Rinomina proda');
  assert.match(currentForm().textContent, /il nome cambia solo in questa bozza/);
  await change(field('Nome'), 'Proda insalate');
  await submit();
  assert.equal(draftBed().name, 'Proda insalate');
  assert.equal(f().bedRenames, undefined);
});

test('on a phone Rename bed beside the garden map is off and says that the recorded garden could not be loaded', async (t) => {
  await chooseBedOnPhone(t, { records: [recorded()], timelineLoad: lost });
  assert.equal(button('Rename bed').disabled, true);
  assert.match(renameReason(), unreadable);
});

test('on a phone the settings of a bed say that the recorded garden could not be loaded, under the name', async (t) => {
  t.after(emulatePhone());
  await openSettings({ timelineLoad: lost });
  assert.equal(nameField().disabled, true);
  assert.match(settings().textContent, unreadable);
});

test('on a phone the settings of a bed still wait for the recorded garden, with the reason under the name', async (t) => {
  t.after(emulatePhone());
  await withWorkHeld(async (release) => {
    assert.equal(nameField().disabled, true);
    assert.match(settings().textContent, unread);
    await release();
    assert.equal(nameField().disabled, false);
  });
});
