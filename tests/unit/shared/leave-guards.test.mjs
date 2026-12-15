import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { createLeaveGuards, nextGuard } = await loadModule('src/shared/navigation/leaveGuards.ts', 'leave-guards');
after(cleanupModules);

const guard = (help) => ({ key: help, save: async () => true, discard() {}, pending: false, help });

test('the form registered last answers, and removing it hands back to the one before', () => {
  const guards = createLeaveGuards();
  assert.equal(guards.active(), null);

  const first = guard('first'),
    second = guard('second');
  const removeFirst = guards.register(first);
  const removeSecond = guards.register(second);
  assert.equal(guards.active(), second);

  removeSecond();
  assert.equal(guards.active(), first);
  removeFirst();
  assert.equal(guards.active(), null);
});

test('a form removed out of turn leaves the later one answering', () => {
  const guards = createLeaveGuards();
  const first = guard('first'),
    second = guard('second');
  const removeFirst = guards.register(first);
  guards.register(second);

  removeFirst();
  assert.equal(guards.active(), second);
  removeFirst();
  assert.equal(guards.active(), second);
});

test('the active guard is the same object until the list changes', () => {
  const guards = createLeaveGuards();
  guards.register(guard('only'));
  assert.equal(guards.active(), guards.active());
});

test('a subscriber hears every change until it stops listening', () => {
  const guards = createLeaveGuards();
  let heard = 0;
  const stop = guards.subscribe(() => heard++);

  const remove = guards.register(guard('only'));
  remove();
  assert.equal(heard, 2);

  stop();
  guards.register(guard('later'));
  assert.equal(heard, 2);
});

test('leaving asks each changed form in turn, the last registered first', () => {
  const guards = createLeaveGuards();
  const bed = guard('bed'),
    composter = guard('composter');
  guards.register(bed);
  guards.register(composter);
  assert.equal(nextGuard(guards.list(), new Set()), composter);
  assert.equal(nextGuard(guards.list(), new Set(['composter'])), bed);
  assert.equal(nextGuard(guards.list(), new Set(['composter', 'bed'])), null);
});

test('a form that registers again with the same key is not asked twice', () => {
  const guards = createLeaveGuards();
  const remove = guards.register(guard('bed'));
  remove();
  guards.register({ ...guard('bed'), pending: true });
  assert.equal(nextGuard(guards.list(), new Set(['bed'])), null);
});
