/*
 * The garden document while an editor has it open: the document, its Undo history and its save
 * queue in one place. Every change it takes is saved, Undo and Redo too; a refused or empty
 * change sends nothing. Its snapshot is one value, the same until something changes.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const {
  GardenDocumentSession,
  conflicted,
  DataError,
  english: t,
} = await loadModule('tests/unit/gardens/document-session-modules.ts', 'document-session');

after(cleanupModules);

const bed = { id: 'bed-a', name: 'Bed A', xCm: 100, yCm: 100, widthCm: 100, lengthCm: 200 };

const saved = {
  id: 'garden-1',
  ownerId: 'owner-1',
  name: 'Herb garden',
  version: 1,
  dimensions: { widthCm: 500, lengthCm: 400 },
  beds: [bed],
  updatedAt: '2026-01-01',
};

const context = { t, newId: () => 'new-bed' };

// A session whose saves are kept, answered at once with the next version unless told to fail.
function session({ fail } = {}) {
  const sent = [];
  const answered = [];
  const made = new GardenDocumentSession(saved, {
    save: async (current, document) => {
      sent.push(document);
      const problem = fail?.(sent.length);
      if (problem) throw problem;
      return { ...current, ...document, version: current.version + 1 };
    },
    onSaved: (garden) => answered.push(garden),
  });
  return { made, sent, answered };
}

const rename = (name) => ({ kind: 'renamed', name });

test('a change it takes is saved and shown, and Undo and Redo are saved too', async () => {
  const { made, sent, answered } = session();
  assert.deepEqual(made.edit(rename('Allotment'), context), { id: undefined });
  assert.equal(made.getSnapshot().document.name, 'Allotment');
  assert.equal(made.getSnapshot().canUndo, true);
  await made.flush();
  assert.deepEqual(
    sent.map((document) => document.name),
    ['Allotment'],
  );
  assert.equal(answered.at(-1).version, 2);
  made.undo();
  assert.equal(made.getSnapshot().document.name, 'Herb garden');
  assert.equal(made.getSnapshot().canRedo, true);
  made.redo();
  await made.flush();
  assert.deepEqual(
    sent.map((document) => document.name),
    ['Allotment', 'Herb garden', 'Allotment'],
  );
  assert.equal(made.lastSavedGarden().version, 4);
});

test('a refused change, or one that changes nothing, sends nothing and keeps the history', async () => {
  const { made, sent } = session();
  const before = made.getSnapshot();
  assert.deepEqual(made.edit(rename('  '), context), { error: { key: 'editor.gardenNameInvalid' } });
  assert.deepEqual(made.edit(rename('Herb garden'), context), { id: undefined });
  await made.flush();
  assert.equal(made.getSnapshot(), before, 'the snapshot is the same value');
  assert.deepEqual(sent, []);
  assert.equal(made.getSnapshot().canUndo, false);
});

test('a new bed comes back with its id, and each change it takes is told to the editor', () => {
  const edited = [];
  const made = new GardenDocumentSession(saved, {
    save: async (current) => current,
    onSaved() {},
    onEdit: () => edited.push('edit'),
  });
  const { id } = made.edit({ kind: 'bed-saved', details: { name: 'Bed B', widthCm: 50, lengthCm: 50 } }, context);
  assert.equal(id, 'new-bed');
  assert.ok(made.getSnapshot().document.beds.some((item) => item.id === 'new-bed'));
  made.undo();
  made.edit(rename(''), context);
  assert.deepEqual(edited, ['edit', 'edit']);
});

test('a failed save is the status, with its error; Retry sends the latest document again', async () => {
  let failing = true;
  const { made, sent } = session({ fail: () => (failing ? new Error('Offline') : undefined) });
  const seen = [];
  made.subscribe(() => seen.push(made.getSnapshot().status.state));
  made.edit(rename('Allotment'), context);
  await tick();
  const { status } = made.getSnapshot();
  assert.equal(status.state, 'error');
  assert.equal(status.error.kind, 'offline');
  assert.equal(conflicted(status), false);
  made.edit(rename('Allotment 2'), context);
  await tick();
  assert.equal(sent.length, 1, 'nothing more is sent while the save is failed');
  failing = false;
  await made.retry();
  assert.deepEqual(made.getSnapshot().status, { state: 'saved' });
  assert.deepEqual(
    sent.map((document) => document.name),
    ['Allotment', 'Allotment 2'],
  );
  const steps = seen.filter((state, index) => state !== seen[index - 1]);
  assert.deepEqual(steps, ['saving', 'error', 'saving', 'saved']);
});

test('a conflict is read from the error, and Retry sends again without clearing it', async () => {
  const { made, sent } = session({ fail: () => new DataError('conflict', { message: 'Changed elsewhere' }) });
  made.edit(rename('Allotment'), context);
  await tick();
  assert.equal(conflicted(made.getSnapshot().status), true);
  assert.deepEqual(Object.keys(made.getSnapshot().status).sort(), ['error', 'state']);
  await made.retry();
  assert.equal(sent.length, 2);
  assert.equal(conflicted(made.getSnapshot().status), true, 'only Reload clears it');
});

test('discard drops what a failed save left, and adopt takes a garden saved elsewhere', async () => {
  const { made, sent } = session({ fail: () => new Error('Offline') });
  made.edit(rename('Allotment'), context);
  await tick();
  made.discard();
  assert.deepEqual(made.getSnapshot().status, { state: 'saved' });
  await made.flush();
  assert.equal(sent.length, 1);
  made.adopt({ ...saved, version: 7 });
  assert.equal(made.lastSavedGarden().version, 7);
});

test('the owner hears each status of the save as it changes, and nothing while it stays', async () => {
  let failing = true;
  const heard = [];
  const made = new GardenDocumentSession(saved, {
    save: async (current, document) => {
      if (failing) throw new Error('Offline');
      return { ...current, ...document, version: current.version + 1 };
    },
    onSaved() {},
    onStatus: (status) => heard.push(status.state),
  });
  made.edit(rename('Allotment'), context);
  await tick();
  made.edit(rename('Allotment 2'), context);
  failing = false;
  await made.retry();
  assert.deepEqual(heard, ['saving', 'error', 'saving', 'saved']);
  made.adopt({ ...saved, version: 9 });
  made.discard();
  assert.deepEqual(
    heard,
    ['saving', 'error', 'saving', 'saved'],
    'a garden adopted or discarded while saved stays saved',
  );
});

test('a bed renamed elsewhere takes its name in every step, as the next version, and sends nothing', async () => {
  const { made, sent } = session();
  made.edit({ kind: 'bed-moved', bedId: bed.id, proposed: { xCm: 200, yCm: 100 } }, context);
  await made.flush();
  made.followRename({ bedId: bed.id, was: 'Bed A', name: 'Salad bed' });
  const [shown] = made.getSnapshot().document.beds;
  assert.deepEqual([shown.name, shown.xCm], ['Salad bed', 200]);
  assert.deepEqual([made.lastSavedGarden().version, made.lastSavedGarden().beds[0].name], [3, 'Salad bed']);
  assert.equal(sent.length, 1);
  made.undo();
  await made.flush();
  assert.deepEqual(sent.at(-1).beds, [{ ...bed, name: 'Salad bed' }]);
});

test('a draft that calls the bed something else keeps its own name and its version', () => {
  const { made } = session();
  made.followRename({ bedId: bed.id, was: 'Raised bed', name: 'Salad bed' });
  assert.equal(made.getSnapshot().document.beds[0].name, 'Bed A');
  assert.equal(made.lastSavedGarden().version, 1);
});
