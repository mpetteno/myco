import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  button,
  calendar,
  canvasProps,
  change,
  click,
  editDraft,
  f,
  inspectAction,
  move,
  open,
  record,
  selectedPage,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

test('corrections use explicit editor mode, preserve normal draft Undo, and change only the selected record', async () => {
  const early = record('early', '2026-01-01'),
    later = record('later', '2026-02-01');
  await open({ historyEvents: [early, later] });
  await editDraft();
  await move(50);
  await switchPage('inspect');
  await calendar();
  await change(document.querySelector('aside input[type="date"]'), '2026-01-02');
  await inspectAction('Correct record');
  assert.equal(selectedPage(), 'drafts');
  assert.ok(visible('[data-editor-mode="correction"]')[0]);
  assert.equal(visible('#garden-draft-choice').length, 0);
  assert.equal(button('Draft actions'), undefined);
  await move(125);
  await switchPage('inspect');
  assert.match(document.querySelector('dialog').textContent, /Discard/);
  await click('Keep editing');
  await click('Save correction');
  await submit();
  assert.equal(selectedPage(), 'inspect');
  assert.equal(f().historyEvents.find((value) => value.id === 'early').document.beds[0].xCm, 125);
  assert.deepEqual(
    f().historyEvents.find((value) => value.id === 'later'),
    later,
  );
  assert.equal(f().drafts[0].document.beds[0].xCm, 50);
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 50);
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
});

test('cancelling a local correction discards only that correction and restores the unchanged named draft', async () => {
  await open();
  const before = structuredClone(f().historyEvents);
  await editDraft();
  await move(50);
  await switchPage('inspect');
  await inspectAction('Correct record');
  await move(125);
  await click('Cancel correction');
  assert.match(document.querySelector('dialog').textContent, /Discard/);
  await click('Discard changes');
  assert.equal(selectedPage(), 'inspect');
  assert.deepEqual(f().historyEvents, before);
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 50);
});

test('a conflicted correction keeps local edits until an explicit reload and never overwrites a newer record', async () => {
  await open();
  await inspectAction('Correct record');
  await move(125);
  f().historyEvents[0].eventVersion = 2;
  f().historyEvents[0].document.beds[0].xCm = 225;
  await click('Save correction');
  await submit();
  assert.match(document.querySelector('dialog').textContent, /changed in another session/);
  await click('Cancel');
  assert.equal(canvasProps('garden').beds[0].xCm, 125);
  await click('More');
  await click('Reload version');
  await click('Discard changes');
  assert.equal(canvasProps('garden').beds[0].xCm, 225);
  assert.equal(f().historyEvents[0].eventVersion, 2);
});
