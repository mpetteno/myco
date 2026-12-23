/*
 * What a change to a composter leaves behind: the question before a removal, the line and the
 * focus after a save, and its words in the history, in the language of whoever reads them.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { readAgain } from '../../support/ui/dom.mjs';
import {
  act,
  agenda,
  button,
  calendar,
  canvasProps,
  change,
  click,
  currentForm,
  day,
  editDraft,
  f,
  field,
  garden,
  historyPanel,
  inspectAction,
  open,
  record,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

const bin = { id: crypto.randomUUID(), name: 'Bin A', shape: 'cube', sideCm: 50, xCm: 300, yCm: 0 };

const details = { name: 'Bin A', shape: 'cube', sideCm: 50 };

// A garden whose latest record is the change of its composter, worded by an English reader.
const changedBin = () => ({
  ...record('changed', day(), { ...garden, composters: [bin] }),
  title: 'Composter edited · Bin A',
  notes: 'Side length · 40 cm → 50 cm',
  composterChange: { kind: 'edited', composter: details, previous: { ...details, sideCm: 40 } },
});

const dialogs = () => [...document.querySelectorAll('dialog[open]')];

const inDialog = (label) =>
  act(async () =>
    [...dialogs().at(-1).querySelectorAll('button')].find((item) => item.textContent.trim() === label).click(),
  );

async function editBin() {
  await open({ records: [record('current', day(), { ...garden, composters: [bin] })] });
  await act(async () => canvasProps('garden').selection.onSelect(bin.id, { openDetails: true }));
  await click('Edit composter');
}

test('removing a composter asks first, and Cancel keeps it', async () => {
  await editBin();
  await click('Remove composter');
  assert.equal(dialogs().length, 1);
  assert.equal(dialogs()[0].getAttribute('role'), 'alertdialog');
  assert.match(dialogs()[0].textContent, /Remove “Bin A”\?/);
  assert.match(dialogs()[0].textContent, /Its removal is recorded in the garden’s history\./);
  await inDialog('Cancel');
  assert.equal(f().records.length, 1);
  assert.ok(button('Save composter'), 'the form is still open');
  await click('Remove composter');
  await inDialog('Remove composter');
  assert.equal(dialogs().length, 0);
  assert.deepEqual(f().records.at(-1).scene.composters, []);
  assert.equal(document.activeElement?.hasAttribute('data-editor-drawing'), true);
});

test('Remove composter comes after Save', async () => {
  await editBin();
  const order = button('Save composter').compareDocumentPosition(button('Remove composter'));
  assert.ok(order & window.Node.DOCUMENT_POSITION_FOLLOWING);
});

test('a removal that is refused says why in its question', async () => {
  await editBin();
  await click('Remove composter');
  f().failing('saveComposter');
  await inDialog('Remove composter');
  assert.match(dialogs()[0]?.textContent ?? '', /Could not connect\. Check your connection and try again\./);
  assert.equal(f().records.length, 1);
});

test('a saved composter is said, selected and has the focus', async () => {
  await open();
  await switchPage('actualState');
  await click('Add composter');
  await change(document.getElementById('composter-side'), '50');
  document.getElementById('composter-side').focus();
  await act(async () =>
    visible('aside form')
      .find((form) => form.querySelector('#composter-name'))
      .requestSubmit(),
  );
  const said = () => visible('[role="status"]').some((line) => line.textContent === 'Composter saved.');
  const [added] = f().records.at(-1).scene.composters;
  assert.ok(said());
  assert.equal(canvasProps('garden').selection.selectedId, added.id);
  assert.equal(document.activeElement?.hasAttribute('data-editor-drawing'), true);
  await act(async () => canvasProps('garden').selection.onSelect(added.id, { openDetails: true }));
  assert.equal(said(), false, 'it goes with the next step');
  await click('Edit composter');
  await change(document.getElementById('composter-side'), '60');
  await click('Save composter');
  assert.ok(said());
  assert.equal(canvasProps('garden').selection.selectedId, added.id);
});

test('the saved line and its selection do not come back with the garden', async () => {
  await editBin();
  await change(document.getElementById('composter-side'), '60');
  await click('Save composter');
  const said = () => visible('[role="status"]').some((line) => line.textContent === 'Composter saved.');
  assert.ok(said());
  await act(async () => canvasProps('garden').selection.onSelect(null, { openDetails: false }));
  await click('Seedbed');
  await click('Garden');
  assert.equal(said(), false);
  assert.equal(canvasProps('garden').selection.selectedId, null);
});

test('a composter whose answer was lost is saved by pressing again', async () => {
  await open();
  await switchPage('actualState');
  await click('Add composter');
  await change(document.getElementById('composter-side'), '50');
  const send = () =>
    act(async () =>
      visible('aside form')
        .find((form) => form.querySelector('#composter-name'))
        .requestSubmit(),
    );
  f().losing('saveComposter');
  await send();
  const count = f().records.length;
  assert.match(document.querySelector('aside').textContent, /Could not connect/);
  // The store reads the work again meanwhile: the composter is on the map, and its form is still open.
  await readAgain();
  assert.equal(canvasProps('garden').composters.length, 1);
  await send();
  assert.equal(document.getElementById('composter-name'), null, 'the form closed');
  assert.ok(visible('[role="status"]').some((line) => line.textContent === 'Composter saved.'));
  assert.equal(f().records.length, count, 'it is saved once');
});

test('two presses of Save in one tick save a composter once', async () => {
  await editBin();
  await change(document.getElementById('composter-side'), '60');
  let saves = 0;
  f().composterSave = () => {
    saves += 1;
  };
  const form = document.getElementById('composter-name').closest('form');
  await act(async () => {
    form.requestSubmit();
    form.requestSubmit();
  });
  assert.equal(saves, 1);
  assert.equal(visible('[role="alert"]').filter((line) => line.textContent).length, 0);
});

test("a composter's change is worded in the reader's language", async () => {
  await open({ locale: 'it', records: [changedBin()] });
  await click('Calendario');
  const entry = visible('aside ol > li button')[0];
  assert.match(entry.textContent, /Compostiera modificata · Bin A/);
  assert.match(document.querySelector('aside').textContent, /Compostiera modificata · Bin A/);
  assert.doesNotMatch(document.body.textContent, /Composter edited/);
});

test("a composter's change is of the kind Composter everywhere", async () => {
  await open({ records: [changedBin()] });
  await calendar();
  assert.match(agenda()[0].textContent, /Composter edited · Bin A/);
  await click('Filters');
  await change(
    visible('aside select').find((item) => item.querySelector('option[value="harvest"]')),
    'composter',
  );
  assert.equal(agenda().length, 1);
  await editDraft();
  await click('History');
  assert.match(historyPanel().textContent, /Composter edited · Bin A/);
  assert.match(historyPanel().textContent, /· Composter ·/);
  assert.doesNotMatch(historyPanel().textContent, /Layout work/);
});

test('a correction that keeps the words of a composter keeps the saved ones, and new words take their place', async () => {
  const saved = { ...changedBin(), title: 'Compostiera modificata · Bin A', notes: 'Lato · 40 cm → 50 cm' };
  await open({ records: [saved] });
  const stored = () => f().records.find((item) => item.id === 'changed');
  const correct = async () => {
    await inspectAction('Correct record');
    await click('Save correction');
    assert.equal(field('Title').value, 'Composter edited · Bin A');
  };
  await correct();
  assert.equal(currentForm().querySelector('textarea').value, 'Side length · 40 cm → 50 cm');
  await submit();
  assert.equal(stored().version, 2);
  assert.deepEqual([stored().title, stored().notes], [saved.title, saved.notes]);
  await correct();
  await change(currentForm().querySelector('textarea'), 'It was the big one');
  await submit();
  assert.deepEqual([stored().title, stored().notes], ['Composter edited · Bin A', 'It was the big one']);
  await calendar();
  assert.match(document.querySelector('aside').textContent, /It was the big one/);
});

// Corrects the composter of the record on screen and opens the correction's dialog.
async function correctBin(press) {
  await inspectAction('Correct record');
  await act(async () => canvasProps('garden').selection.onSelect(bin.id, { openDetails: true }));
  await press();
  await click('Save correction');
}

test(
  'a correction of the composter itself changes the words of its record',
  { todo: 'red: the words stay as they were' },
  async () => {
    await open({ records: [changedBin()] });
    const stored = () => f().records.find((item) => item.id === 'changed');
    await correctBin(async () => {
      await change(document.getElementById('composter-side'), '60');
      await click('Save composter');
    });
    assert.equal(field('Title').value, 'Composter edited · Bin A');
    assert.equal(currentForm().querySelector('textarea').value, 'Side length · 40 cm → 60 cm');
    await submit();
    assert.equal(stored().notes, 'Side length · 40 cm → 60 cm');
    assert.equal(f().recordEdits.at(-1).wordsByApp, true);
    await calendar();
    assert.match(document.querySelector('aside').textContent, /40 cm → 60 cm/);
  },
);

test(
  'a record whose composter is taken away by a correction is one of the garden layout',
  { todo: 'red: it still says that the composter was edited' },
  async () => {
    await open({ records: [{ ...changedBin(), composterChange: { kind: 'added', composter: details } }] });
    await correctBin(async () => {
      await click('Remove composter');
      if (dialogs().length) await inDialog('Remove composter');
    });
    assert.equal(field('Title').value, 'Garden layout');
    assert.equal(currentForm().querySelector('textarea').value, '');
    await submit();
    assert.equal(f().records.find((item) => item.id === 'changed').title, 'Garden layout');
  },
);
