import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { GardenSaveQueue, GardenStorageError } = await loadModule('tests/support/modules/gardens.ts', 'queue');
after(cleanupModules);

const initial = {
  id: 'garden-1',
  ownerId: 'owner-1',
  name: 'Herb garden',
  version: 1,
  dimensions: { widthCm: 500, lengthCm: 300 },
  beds: [],
  updatedAt: '2026-01-01',
};

const document = (name) => ({ name, dimensions: initial.dimensions, beds: [] });

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

test('serializes saves, coalesces pending edits and waits for the latest version before leaving', async () => {
  const calls = [],
    saved = [],
    requests = [];
  const queue = new GardenSaveQueue(
    initial,
    (current, next) => {
      const request = deferred();
      requests.push(request);
      calls.push({ current, next });
      return request.promise;
    },
    (garden) => saved.push(garden),
  );
  queue.enqueue(document('First'));
  queue.enqueue(document('Second'));
  queue.enqueue(document('Latest'));
  let left = false;
  const leaving = queue.flush().then(() => {
    left = true;
  });
  assert.equal(calls.length, 1);
  assert.equal(queue.getSnapshot().state, 'saving');
  requests[0].resolve({ ...initial, ...calls[0].next, version: 2 });
  await tick();
  assert.equal(left, false);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].current.version, 2);
  assert.equal(calls[1].next.name, 'Latest');
  requests[1].resolve({ ...initial, ...calls[1].next, version: 3 });
  await leaving;
  assert.equal(queue.getSnapshot().state, 'saved');
  assert.equal(saved.at(-1).name, 'Latest');
});

test('a failed save retains the newest layout and explicit retry uses the last saved version', async () => {
  const first = deferred(),
    calls = [];
  const queue = new GardenSaveQueue(
    initial,
    async (current, next) => {
      calls.push({ current, next });
      if (calls.length === 1) return first.promise;
      return { ...current, ...next, version: current.version + 1 };
    },
    () => {},
  );
  queue.enqueue(document('Failed'));
  queue.enqueue(document('Newer'));
  const failure = assert.rejects(queue.flush());
  first.reject(new Error('Offline'));
  await failure;
  assert.equal(queue.getSnapshot().state, 'error');
  queue.enqueue(document('Newest'));
  assert.equal(calls.length, 1, 'does not repeatedly retry while offline');
  await queue.flush();
  assert.equal(calls[1].current.version, 1);
  assert.equal(calls[1].next.name, 'Newest');
  assert.equal(queue.getSnapshot().state, 'saved');
});

test('a version conflict keeps unsaved edits and exposes reload feedback', async () => {
  const sent = [];
  const queue = new GardenSaveQueue(
    initial,
    async (_current, next) => {
      sent.push(next.name);
      throw new GardenStorageError('Changed elsewhere', { conflict: true });
    },
    () => {},
  );
  queue.enqueue(document('Local'));
  await assert.rejects(queue.flush());
  assert.equal(queue.getSnapshot().state, 'error');
  assert.equal(queue.getSnapshot().conflict, true);
  assert.equal(queue.getSnapshot().message, 'Changed elsewhere');
  await assert.rejects(queue.flush());
  assert.deepEqual(sent, ['Local', 'Local']);
});

test('the current garden cannot be replaced while a save is in flight', async () => {
  const request = deferred();
  const queue = new GardenSaveQueue(
    initial,
    () => request.promise,
    () => {},
  );
  queue.enqueue(document('Local'));
  assert.throws(() => queue.adopt({ ...initial, version: 5 }), /Finish saving/);
  assert.equal(queue.getCurrent(), initial);
  request.resolve({ ...initial, version: 2 });
  await queue.flush();
});

test('the current garden cannot be replaced while an edit waits after a failure', async () => {
  const queue = new GardenSaveQueue(
    initial,
    async () => {
      throw new GardenStorageError('Offline');
    },
    () => {},
  );
  queue.enqueue(document('Local'));
  await assert.rejects(queue.flush());
  assert.throws(() => queue.adopt({ ...initial, version: 5 }), /Finish saving/);
  assert.equal(queue.getCurrent(), initial);
});

test('replacing the current garden reports it as saved', () => {
  const saved = [];
  const queue = new GardenSaveQueue(
    initial,
    async () => initial,
    (garden) => saved.push(garden),
  );
  const adopted = { ...initial, version: 5, name: 'Renamed' };
  queue.adopt(adopted);
  assert.deepEqual(saved, [adopted]);
  assert.equal(queue.getSnapshot().state, 'saved');
});

test('a completed work result advances the save base before subsequent edits', async () => {
  const calls = [];
  const queue = new GardenSaveQueue(
    initial,
    async (current, next) => {
      calls.push(current.version);
      return { ...current, ...next, version: current.version + 1 };
    },
    () => {},
  );
  queue.adopt({ ...initial, version: 5, name: 'Completed work' });
  queue.enqueue(document('Next edit'));
  await queue.flush();
  assert.deepEqual(calls, [5]);
  assert.equal(queue.getCurrent().version, 6);
});

test('discard drops the document a refused save left waiting, so leaving sends nothing', async () => {
  let calls = 0;
  const queue = new GardenSaveQueue(
    initial,
    async () => {
      calls++;
      throw Object.assign(new Error('denied'), { code: '42501' });
    },
    () => {},
  );
  queue.enqueue(document('Refused'));
  await tick();
  assert.equal(queue.getSnapshot().state, 'error');
  queue.discard();
  assert.deepEqual(queue.getSnapshot(), { state: 'saved', message: '', conflict: false });
  await queue.flush();
  assert.equal(calls, 1);
});

test('a keyed error from the save keeps its key, so the banner words it in the reader language', async () => {
  const queue = new GardenSaveQueue(
    initial,
    async () => {
      throw new GardenStorageError('No drafts yet.', { translationKey: 'workspace.noDrafts' });
    },
    () => {},
  );
  queue.enqueue(document('Autosaved'));
  await assert.rejects(queue.flush());
  assert.equal(queue.getSnapshot().state, 'error');
  assert.equal(queue.getSnapshot().translationKey, 'workspace.noDrafts');
});

test(
  'a save refused with a key and values keeps the values',
  { todo: 'red: the save queue keeps the whole error (Stage 5)' },
  async () => {
    const refused = new GardenStorageError('Leave at least 30 cm.', {
      translationKey: 'planting.validation.minimum',
      values: { minimum: 30 },
    });
    const queue = new GardenSaveQueue(
      initial,
      async () => {
        throw refused;
      },
      () => {},
    );
    queue.enqueue(document('Autosaved'));
    await assert.rejects(queue.flush());
    assert.equal(queue.getSnapshot().error, refused);
    assert.deepEqual(queue.getSnapshot().error.values, { minimum: 30 });
  },
);
