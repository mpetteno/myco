/*
 * useSave (src/shared/hooks/useSave.ts): one save at a time, the request ids of a call kept
 * with the person's store until it succeeds, the failure held as a value, and the reads a save
 * names read again before it answers. See docs/code-style.md, "State".
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { QueryObserver } from '@tanstack/react-query';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import * as page from '../../support/ui/dom.mjs';

const { act, createElement, queries, render } = page;
const { useSave } = await loadModule('src/shared/hooks/useSave.ts', 'use-save', { external: ['react'] });

after(cleanupModules);

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// What the Supabase client reports when no answer came.
const lostAnswer = () => ({ message: 'TypeError: Failed to fetch', code: '' });

// Mounts a screen that saves through useSave, under the name `test` unless given; returns the
// hook's value as the last render saw it. A second mount replaces the first screen, in the same store.
async function mount(options) {
  const seen = { renders: 0 };
  function Screen() {
    Object.assign(seen, useSave({ name: 'test', ...options }));
    seen.renders += 1;
    return null;
  }
  await render(createElement(Screen));
  return seen;
}

// A save the test answers by hand: `calls` holds what each run sent, with its `resolve` and `reject`.
function heldSave() {
  const calls = [];
  const save = (input, ids) => new Promise((resolve, reject) => calls.push({ input, ids, resolve, reject }));
  return { calls, save };
}

// A save that loses its answer `failures` times and then succeeds; `sent` holds the ids of each run.
function flakySave(failures = 1) {
  const sent = [];
  const save = async (input, ids) => {
    sent.push(ids);
    if (sent.length <= failures) throw lostAnswer();
    return 'saved';
  };
  return { sent, save };
}

// Runs the save and waits for its answer.
async function run(screen, input) {
  let outcome;
  await act(async () => {
    outcome = await screen.run(input);
  });
  return outcome;
}

test('two runs in one tick call the save once, and the second answers busy, not saved', async () => {
  const { calls, save } = heldSave();
  const screen = await mount({ save });
  const presses = [];
  await act(async () => {
    presses.push(screen.run('a'), screen.run('a'));
  });
  assert.equal(calls.length, 1);
  assert.deepEqual(await presses[1], { status: 'busy' });
  assert.equal(screen.pending, true);
  assert.deepEqual(await run(screen, 'a'), { status: 'busy' }, 'a later press, while the save still runs');
  await act(async () => calls[0].resolve('done'));
  assert.deepEqual(await presses[0], { status: 'saved', result: 'done' });
  assert.equal(screen.pending, false);
  await act(async () => void screen.run('a'));
  assert.equal(calls.length, 2, 'once it has answered, the next press is sent');
});

test('a retry after a lost answer sends the same id', async () => {
  const { sent, save } = flakySave();
  const screen = await mount({ save, requestIds: 1 });
  assert.equal((await run(screen, { name: 'Bed' })).status, 'failed');
  assert.equal((await run(screen, { name: 'Bed' })).status, 'saved');
  assert.match(sent[0][0], uuid);
  assert.deepEqual(sent[1], sent[0]);
});

test('a changed payload sends a new id', async () => {
  const { sent, save } = flakySave();
  const screen = await mount({ save, requestIds: 1 });
  await run(screen, { name: 'Bed' });
  await run(screen, { name: 'Border' });
  assert.match(sent[1][0], uuid);
  assert.notEqual(sent[1][0], sent[0][0]);
});

test('a success forgets the id: the same payload saved again is a new request', async () => {
  const { sent, save } = flakySave(0);
  const screen = await mount({ save, requestIds: 1 });
  await run(screen, { name: 'Bed' });
  await run(screen, { name: 'Bed' });
  assert.notEqual(sent[1][0], sent[0][0]);
});

test('a call that needs two ids gets two, and a retry sends both again', async () => {
  const { sent, save } = flakySave();
  const screen = await mount({ save, requestIds: 2 });
  await run(screen, 'record');
  await run(screen, 'record');
  assert.equal(sent[0].length, 2);
  assert.notEqual(sent[0][0], sent[0][1]);
  assert.deepEqual(sent[1], sent[0]);
});

test('the ids are kept by key: a save under another key neither takes nor drops them', async () => {
  const { sent, save } = flakySave();
  const screen = await mount({ save, requestIds: 1, key: (input) => input.row });
  await run(screen, { row: 'a', title: 'Sow' });
  await run(screen, { row: 'b', title: 'Water' });
  // The key says what a request is: the same row is the same request, whatever else was typed.
  await run(screen, { row: 'a', title: 'Sow carrots' });
  assert.notEqual(sent[1][0], sent[0][0]);
  assert.deepEqual(sent[2], sent[0]);
});

test('the ids outlive the screen: a screen opened again sends the same ids for the same save', async () => {
  const { sent, save } = flakySave();
  const first = await mount({ name: 'note', save, requestIds: 1 });
  assert.equal((await run(first, 'a')).status, 'failed');
  const second = await mount({ name: 'note', save, requestIds: 1 });
  assert.equal((await run(second, 'a')).status, 'saved');
  assert.deepEqual(sent[1], sent[0]);
});

test(
  'a save the server refused keeps no ids: the next run sends new ones',
  { todo: 'red: a refused save keeps its ids (Stage 6)' },
  async () => {
    const sent = [];
    const save = async (input, ids) => {
      sent.push(ids);
      // The database answered: the row changed meanwhile, and nothing was written.
      if (sent.length === 1) throw { message: 'Draft changed', code: '40001' };
      return 'saved';
    };
    const screen = await mount({ name: 'copy', save, requestIds: 2 });
    assert.equal((await run(screen, 'a')).status, 'failed');
    assert.equal((await run(screen, 'a')).status, 'saved');
    assert.notEqual(sent[1][0], sent[0][0]);
    assert.notEqual(sent[1][1], sent[0][1]);
  },
);

test('an answer that does not say whether the save was written keeps the ids', async () => {
  const sent = [];
  const save = async (input, ids) => {
    sent.push(ids);
    // A gateway's error: the database may have written before the answer was lost.
    if (sent.length === 1) throw { message: 'Bad gateway', status: 502 };
    return 'saved';
  };
  const screen = await mount({ name: 'copy', save, requestIds: 1 });
  assert.equal((await run(screen, 'a')).status, 'failed');
  assert.equal((await run(screen, 'a')).status, 'saved');
  assert.deepEqual(sent[1], sent[0]);
});

test(
  'forget drops the ids kept for an input: its next run is a new request',
  { todo: 'red: useSave cannot forget an input (Stage 6)' },
  async () => {
    const { sent, save } = flakySave();
    const screen = await mount({ name: 'note', save, requestIds: 1 });
    assert.equal((await run(screen, 'a')).status, 'failed');
    await act(async () => screen.forget('a'));
    assert.equal((await run(screen, 'a')).status, 'saved');
    assert.notDeepEqual(sent[1], sent[0]);
  },
);

test('two saves of different names keep their ids apart', async () => {
  const { sent, save } = flakySave(2);
  const first = await mount({ name: 'note', save, requestIds: 1 });
  assert.equal((await run(first, 'a')).status, 'failed');
  const second = await mount({ name: 'loss', save, requestIds: 1 });
  assert.equal((await run(second, 'a')).status, 'failed');
  assert.notDeepEqual(sent[1], sent[0]);
});

test('the ids are the person’s: a new store of loaded data starts with none', async () => {
  const { sent, save } = flakySave();
  const first = await mount({ name: 'note', save, requestIds: 1 });
  assert.equal((await run(first, 'a')).status, 'failed');
  // Signing out drops the store; the next person gets a new one.
  await page.unmount();
  const second = await mount({ name: 'note', save, requestIds: 1 });
  assert.equal((await run(second, 'a')).status, 'saved');
  assert.notDeepEqual(sent[1], sent[0]);
});

test('a save can ask for as many ids as its input needs', async () => {
  const sent = [];
  const screen = await mount({
    name: 'copy',
    save: async (input, ids) => sent.push(ids),
    requestIds: (input) => input.length,
  });
  await run(screen, 'ab');
  await run(screen, 'a');
  assert.deepEqual(
    sent.map((ids) => ids.length),
    [2, 1],
  );
  assert.ok(sent.flat().every((id) => uuid.test(id)));
});

test('with no id declared the input passes through as it is, with no id', async () => {
  const { calls, save } = heldSave();
  const screen = await mount({ save });
  const input = { id: 'the form’s own id', name: 'Roof terrace' };
  await act(async () => void screen.run(input));
  assert.equal(calls[0].input, input);
  assert.deepEqual(calls[0].ids, []);
});

test('a failure is held as the app’s error, until the next run starts or it is cleared', async () => {
  const { calls, save } = heldSave();
  const screen = await mount({ save });
  const presses = [];
  await act(async () => {
    presses.push(screen.run('a'));
  });
  await act(async () => calls[0].reject(lostAnswer()));
  const outcome = await presses[0];
  assert.equal(outcome.status, 'failed');
  assert.equal(outcome.failure.kind, 'offline');
  assert.equal(screen.failure, outcome.failure, 'the screen words the same value');
  assert.equal(screen.pending, false);
  await act(async () => void screen.run('a'));
  assert.equal(screen.failure, undefined, 'a new run starts clean');
  await act(async () => calls[1].reject({ code: '40001', message: 'changed' }));
  assert.equal(screen.failure.kind, 'conflict');
  await act(async () => screen.clear());
  assert.equal(screen.failure, undefined);
});

test('a success marks the reads it names and answers only once they were read again', async () => {
  const key = ['garden', 'garden-a', 'beds'];
  const reads = [];
  const observer = new QueryObserver(queries(), {
    queryKey: key,
    queryFn: () => new Promise((resolve) => reads.push(resolve)),
  });
  const stop = observer.subscribe(() => {});
  await act(async () => reads[0](['bed 1']));
  const { calls, save } = heldSave();
  const screen = await mount({ save, marks: () => [key] });
  let answer;
  await act(async () => {
    void screen.run('a').then((outcome) => {
      answer = outcome;
    });
  });
  await act(async () => calls[0].resolve('done'));
  assert.equal(reads.length, 2, 'the read is made again');
  assert.equal(answer, undefined, 'the save has not answered yet');
  assert.equal(screen.pending, true, 'and the form stays busy');
  await act(async () => reads[1](['bed 1', 'bed 2']));
  assert.deepEqual(answer, { status: 'saved', result: 'done' });
  assert.equal(screen.pending, false);
  assert.deepEqual(observer.getCurrentResult().data, ['bed 1', 'bed 2']);
  stop();
});

test('a failed save marks nothing', async () => {
  let asked = 0;
  const marks = () => {
    asked += 1;
    return [];
  };
  const screen = await mount({ save: async () => Promise.reject(lostAnswer()), marks });
  assert.equal((await run(screen, 'a')).status, 'failed');
  assert.equal(asked, 0);
});

test('an answer after the screen closed sets no state, and the run still answers', async (t) => {
  const complaints = t.mock.method(console, 'error', () => {});
  const { calls, save } = heldSave();
  const screen = await mount({ save });
  const presses = [];
  await act(async () => {
    presses.push(screen.run('a'));
  });
  const renders = screen.renders;
  await act(async () => page.root.unmount());
  await act(async () => calls[0].resolve('done'));
  assert.deepEqual(await presses[0], { status: 'saved', result: 'done' });
  assert.equal(screen.renders, renders);
  assert.equal(complaints.mock.callCount(), 0);
});
