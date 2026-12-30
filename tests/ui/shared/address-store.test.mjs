/*
 * The store over the browser's address: it says which place the address names, goes to a
 * place by adding an entry or by taking the current one's place, follows Back, numbers the
 * entries, and leaves alone what it did not write: the part after the path, and the address
 * of the password link.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { loadModule } from '../../support/loader.mjs';
import '../../support/ui/dom.mjs';

const garden = { screen: 'garden', gardenId: 'garden-a', page: 'actualState', view: 'layout' };
const catalogue = { screen: 'catalogue' };

// Loaded by the first test that needs it.
let loaded;

// A store someone listens to, with the number of times it said the address changed. The tests
// share one window and run in any order: the store starts on a new last entry with the current
// address, so the entries an earlier test left ahead of it (after a Back) are gone.
async function listening() {
  window.history.pushState(null, '', window.location.href);
  loaded ??= loadModule('src/shared/navigation/addressStore.ts', 'address-store');
  const { createAddressStore } = await loaded;
  const store = createAddressStore();
  const heard = { count: 0 };
  const stop = store.subscribe(() => heard.count++);
  return { store, heard, stop };
}

// Back and Forward tell the page a task later.
async function moved(move) {
  move();
  await tick();
  await tick();
}

test('going to a place adds an entry and tells the listeners, and Back returns', async (t) => {
  window.history.replaceState(null, '', '/');
  const { store, heard, stop } = await listening();
  t.after(stop);
  assert.deepEqual(store.getSnapshot(), { screen: 'start' });
  const entries = window.history.length;

  store.navigate(garden);
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.deepEqual(store.getSnapshot(), garden);
  assert.equal(store.getSnapshot(), store.getSnapshot(), 'the same place until the address changes');
  assert.equal(window.history.length, entries + 1);
  assert.equal(heard.count, 1);

  store.navigate(garden);
  assert.equal(window.history.length, entries + 1, 'the place it is at adds nothing');

  await moved(() => store.back());
  assert.deepEqual(store.getSnapshot(), { screen: 'start' });
  assert.equal(heard.count, 2);
});

test('taking the place of the current entry adds none and keeps what follows the path', async (t) => {
  window.history.replaceState(null, '', '/?code=abc#state');
  const { store, stop } = await listening();
  t.after(stop);
  const entries = window.history.length;
  store.navigate(garden, 'replace');
  assert.equal(window.location.href, 'http://localhost/g/garden-a?code=abc#state');
  assert.equal(window.history.length, entries);
  store.navigate(catalogue);
  assert.equal(window.location.href, 'http://localhost/catalogue', 'a new entry starts clean');
});

test('the entries are numbered in the order they were made', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  assert.equal(window.history.state.mycoIndex, 0);
  store.navigate(garden);
  store.navigate(catalogue);
  assert.equal(window.history.state.mycoIndex, 2);
  store.navigate({ screen: 'calendar', gardenId: 'garden-a' }, 'replace');
  assert.equal(window.history.state.mycoIndex, 2);
  await moved(() => store.back());
  assert.equal(window.history.state.mycoIndex, 1);
});

test('an entry the store added knows the place it was reached from, and keeps it when replaced', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  assert.equal(store.getPrevious(), undefined, 'the entry the app was opened on has none');
  store.navigate(garden);
  assert.deepEqual(store.getPrevious(), { screen: 'start' });
  store.navigate(catalogue);
  assert.deepEqual(store.getPrevious(), garden);
  assert.equal(store.getPrevious(), store.getPrevious(), 'the same place until it changes');
  store.navigate({ screen: 'calendar', gardenId: 'garden-a' }, 'replace');
  assert.deepEqual(store.getPrevious(), garden, "taking the entry's place keeps where it was reached from");
  await moved(() => store.back());
  assert.deepEqual(store.getPrevious(), { screen: 'start' });
  await moved(() => window.history.forward());
  assert.deepEqual(store.getPrevious(), garden);
});

test('a leave check that holds a Back puts the entry back and tells nobody, and the move is made later', async (t) => {
  const { store, heard, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  store.navigate(catalogue);
  let held;
  const remove = store.guardLeave((go) => {
    held = go;
    return false;
  });
  // The move there and the store's return each reach the page a task later.
  await moved(() => window.history.back());
  await settled();
  assert.equal(window.location.pathname, '/catalogue', 'the person is where they were');
  assert.deepEqual(store.getSnapshot(), catalogue);
  assert.deepEqual(store.getPrevious(), garden);
  assert.equal(heard.count, 2, 'nobody heard of the held move');

  await moved(() => held());
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.deepEqual(store.getSnapshot(), garden);
  assert.equal(heard.count, 3);

  remove();
  await moved(() => window.history.forward());
  assert.equal(window.location.pathname, '/catalogue', 'without the check a move is followed');
});

test("a check that lets the move happen holds nothing, and the store's own Back is not asked", async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  store.navigate(catalogue);
  let asked = 0;
  let allow = true;
  t.after(
    store.guardLeave(() => {
      asked++;
      return allow;
    }),
  );
  await moved(() => window.history.back());
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.equal(asked, 1);

  allow = false;
  await moved(() => store.back());
  assert.equal(window.location.pathname, '/', 'the caller of back() has asked already');
  assert.equal(asked, 1);
});

test('the leave check is told where a Back or Forward goes', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  store.navigate(catalogue);
  const asked = [];
  t.after(
    store.guardLeave((go, to) => {
      asked.push(to);
      return true;
    }),
  );
  await moved(() => window.history.back());
  await moved(() => window.history.forward());
  assert.deepEqual(asked, [garden, catalogue]);
});

test('a held move let through leaves from the entry it was held on: a place taken meanwhile is put there', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  store.navigate(catalogue);
  let held;
  t.after(
    store.guardLeave((go) => {
      if (held) return true;
      held = go;
      return false;
    }),
  );
  await moved(() => window.history.back());
  await settled();
  assert.equal(window.location.pathname, '/catalogue');
  held();
  store.navigate({ screen: 'calendar', gardenId: 'garden-a' }, 'replace');
  await settled();
  assert.equal(window.location.pathname, '/g/garden-a', 'the move arrives where it was going');
  assert.deepEqual(store.getSnapshot(), garden);
  await moved(() => window.history.forward());
  assert.equal(window.location.pathname, '/g/garden-a/calendar', 'the entry it left has the place taken');
});

test('a held move let through before the person is back on the entry it left is made once they are', async (t) => {
  const { store, heard, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  store.navigate(catalogue);
  t.after(
    store.guardLeave((go) => {
      // Steps that end within the same task, as a save with nothing to send.
      void Promise.resolve().then(go);
      return false;
    }),
  );
  await moved(() => window.history.back());
  await settled();
  await settled();
  assert.equal(window.location.pathname, '/g/garden-a', 'the move is made');
  assert.deepEqual(store.getSnapshot(), garden);
  assert.equal(heard.count, 3, 'and heard once');
});

test('a place taken on the way back to the entry a held move left is put there, and the entry the move went to keeps its own', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  const calendar = { screen: 'calendar', gardenId: 'garden-a' };
  store.navigate(garden);
  store.navigate(catalogue);
  let held;
  t.after(
    store.guardLeave((go) => {
      if (held) return true;
      held = go;
      // A screen that changes its place as the move is held, before the browser is back.
      queueMicrotask(() => store.navigate(calendar, 'replace'));
      return false;
    }),
  );
  await moved(() => window.history.back());
  await settled();
  assert.equal(window.location.pathname, '/g/garden-a/calendar', 'the place is on the entry the person is back on');
  assert.deepEqual(store.getSnapshot(), calendar);
  await moved(() => held());
  assert.equal(window.location.pathname, '/g/garden-a', 'the entry the move went to keeps its place');
  assert.deepEqual(store.getSnapshot(), garden);
});

test('a held move let through after the person went to another place is dropped: it went from the entry it left', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  store.navigate(catalogue);
  let held;
  t.after(
    store.guardLeave((go) => {
      if (held) return true;
      held = go;
      return false;
    }),
  );
  await moved(() => window.history.back());
  await settled();
  assert.equal(window.location.pathname, '/catalogue');
  // The person chooses another garden while the held move's steps run.
  const other = { screen: 'garden', gardenId: 'garden-c', page: 'actualState', view: 'layout' };
  store.navigate(other);
  await moved(() => held());
  assert.equal(window.location.pathname, '/g/garden-c', 'the person stays where they went');
  assert.deepEqual(store.getSnapshot(), other);
});

test('a place a check asks for as it holds the move goes on the entry the move left, and the entry it went to keeps its own', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  store.navigate(catalogue);
  const other = { screen: 'garden', gardenId: 'garden-b', page: 'actualState', view: 'layout' };
  let asked = false;
  t.after(
    store.guardLeave(() => {
      if (asked) return true;
      asked = true;
      // A screen kept behind another shows itself again in place of the move.
      store.navigate(other, 'replace');
      return false;
    }),
  );
  await moved(() => window.history.back());
  await settled();
  assert.equal(window.location.pathname, '/g/garden-b', 'the place is on the entry the person is back on');
  assert.deepEqual(store.getSnapshot(), other);
  await moved(() => window.history.back());
  assert.equal(window.location.pathname, '/g/garden-a', 'the entry the move went to keeps its place');
});

// Waits until the store has brought the history to the steps that are open.
async function settled() {
  await new Promise((resolve) => setTimeout(resolve, 30));
}

// A step over the page that closes when Back asks it, unless `stay` is set.
function step(store, level = 1) {
  const opened = { asked: 0, stay: false };
  opened.close = store.addStep({
    level,
    onBack: () => {
      opened.asked++;
      if (!opened.stay) opened.close();
    },
  });
  return opened;
}

// A garden with two steps open over its page, a window above a bed: answers them, the store, what it told its listeners and the entries the history had before them.
async function twoSteps(t) {
  const { store, heard, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  const entries = window.history.length;
  // Opened in the wrong order, as React's effects may: the level says which is on top.
  const window2 = step(store, 9);
  const bed = step(store, 2);
  await settled();
  return { store, heard, entries, window2, bed };
}

test('each step over a page has an entry of its own, on the address of the page', async (t) => {
  const { store, entries } = await twoSteps(t);
  assert.equal(window.history.length, entries + 2);
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.deepEqual(store.getPrevious(), { screen: 'start' }, 'Back on the screen leads where it led');
});

test('Back asks the step on top alone, then the one under it, on the same place', async (t) => {
  const { heard, window2, bed } = await twoSteps(t);
  const told = heard.count;

  await moved(() => window.history.back());
  await settled();
  assert.deepEqual([window2.asked, bed.asked], [1, 0]);
  await moved(() => window.history.back());
  await settled();
  assert.deepEqual([window2.asked, bed.asked], [1, 1]);
  assert.equal(window.history.state.mycoIndex, 1);
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.equal(heard.count, told, 'the place never changed');
});

test('once every step is closed the next Back is an ordinary one', async (t) => {
  await twoSteps(t);
  await moved(() => window.history.back());
  await settled();
  await moved(() => window.history.back());
  await settled();

  // Nothing is open: the next Back is an ordinary one.
  await moved(() => window.history.back());
  assert.equal(window.location.pathname, '/');
});

test('a step that stays open keeps its entry, without a new one', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  const form = step(store);
  form.stay = true;
  await settled();
  const entries = window.history.length;
  await moved(() => window.history.back());
  await settled();
  assert.equal(form.asked, 1);
  assert.equal(window.history.state.mycoIndex, 2, 'the person is on its entry again');
  assert.equal(window.history.length, entries);

  // It closes later, as a draft that is saved first does.
  form.close();
  await settled();
  assert.equal(window.history.state.mycoIndex, 1);
});

test('a step closed on the screen takes its entry away; one that takes its place keeps it', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  const menu = step(store);
  await settled();
  const entries = window.history.length;
  menu.close();
  const account = step(store);
  let moves = 0;
  const count = () => moves++;
  window.addEventListener('popstate', count);
  t.after(() => window.removeEventListener('popstate', count));
  await settled();
  assert.equal(moves, 0);
  assert.equal(window.history.length, entries);
  account.close();
  await settled();
  assert.equal(window.history.state.mycoIndex, 1);
  assert.equal(account.asked, 0, 'a close on the screen asks nobody');
});

test('what Back itself opens gets no entry until the person touches the page, and Back still closes it', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  let prompt;
  store.addStep({ level: 1, onBack: () => (prompt = step(store, 9)) });
  await settled();
  const entries = window.history.length;
  await moved(() => window.history.back());
  await settled();
  assert.equal(window.history.length, entries, 'an entry added without a touch would let the phone skip them all');
  assert.equal(window.history.state.mycoIndex, 2);
  await moved(() => window.history.back());
  await settled();
  assert.equal(prompt.asked, 1);
  assert.equal(window.history.state.mycoIndex, 2, 'the form under it is still open');

  step(store, 9);
  window.dispatchEvent(new window.MouseEvent('click'));
  await settled();
  assert.equal(window.history.state.mycoIndex, 3);
});

test('the entries of one page share its address, whichever one it was changed on', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  const drafts = step(store);
  await settled();
  store.navigate({ ...garden, page: 'drafts', view: 'layout', draftId: 'draft-a' }, 'replace');
  assert.equal(window.location.pathname, '/g/garden-a/drafts/draft-a');
  let asked = 0;
  t.after(store.guardLeave(() => ++asked > 0));
  await moved(() => window.history.back());
  await settled();
  assert.equal(drafts.asked, 1);
  assert.equal(asked, 0, 'the page was not left');
  assert.equal(window.location.pathname, '/g/garden-a/drafts/draft-a', 'until the page says where it is now');
});

test('Back on the screen leaves the page with its steps, and a return finds the ones still open', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  const bed = step(store, 1);
  const menu = step(store, 9);
  await settled();
  // The menu goes with the move; the bed is hidden behind the page it leads to.
  store.navigate(catalogue);
  menu.close();
  bed.close();
  const plant = step(store);
  await settled();
  assert.equal(window.history.state.mycoIndex, 5);

  await moved(() => store.back());
  plant.close();
  step(store, 1);
  await settled();
  assert.equal(plant.asked, 0);
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.equal(window.history.state.mycoIndex, 2, "on the bed's entry, not the menu's");
});

test('entries left by steps open before a reload are gone back over', async (t) => {
  window.history.pushState({ mycoIndex: 4 }, '', '/g/garden-a');
  window.history.pushState({ mycoIndex: 5, mycoStep: 1 }, '');
  window.history.pushState({ mycoIndex: 6, mycoStep: 2 }, '');
  loaded ??= loadModule('src/shared/navigation/addressStore.ts', 'address-store');
  const store = (await loaded).createAddressStore();
  t.after(store.subscribe(() => {}));
  await settled();
  assert.equal(window.history.state.mycoIndex, 4);
});

test('a held move let through after the prompt got its own entry still leaves the page', async (t) => {
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(garden);
  let go;
  let prompt;
  t.after(
    store.guardLeave((later) => {
      if (go) return true;
      go = later;
      prompt = step(store, 9);
      return false;
    }),
  );
  await moved(() => window.history.back());
  await settled();
  window.dispatchEvent(new window.MouseEvent('click'));
  await settled();
  assert.equal(window.history.state.mycoIndex, 2);
  prompt.close();
  await moved(() => go());
  await settled();
  assert.equal(window.location.pathname, '/');
});

test('Forward passes over the entries of closed steps to the page after them', async (t) => {
  window.history.replaceState(null, '', '/g/garden-a');
  const { store, stop } = await listening();
  t.after(stop);
  let closeBed = store.addStep({ level: 1, onBack: () => {} });
  await settled();
  const close = store.addStep({ level: 8, onBack: () => {} });
  await settled();
  store.navigate(catalogue);
  close();
  // The screens left are hidden, and shown again on the way back.
  closeBed();
  await settled();
  await moved(() => window.history.back());
  closeBed = store.addStep({ level: 1, onBack: () => {} });
  await settled();
  assert.equal(window.location.pathname, '/g/garden-a');
  assert.equal(window.history.state.mycoStep, 1, 'only the step still open keeps its entry');

  await moved(() => window.history.forward());
  closeBed();
  await settled();
  assert.equal(window.location.pathname, '/catalogue');
  await moved(() => window.history.back());
  await settled();
  assert.equal(window.location.pathname, '/g/garden-a');
});

test('Forward onto the entry of a closed step returns when no page is after it', async (t) => {
  window.history.replaceState(null, '', '/g/garden-a');
  const { store, stop } = await listening();
  t.after(stop);
  const close = store.addStep({ level: 8, onBack: () => {} });
  await settled();
  close();
  await settled();
  assert.equal(window.history.state.mycoStep ?? 0, 0);
  await moved(() => window.history.forward());
  await settled();
  assert.equal(window.history.state.mycoStep ?? 0, 0);
  assert.equal(window.location.pathname, '/g/garden-a');
});

test('a Forward over closed steps asks the leave check, and stays when it is held', async (t) => {
  window.history.replaceState(null, '', '/g/garden-a');
  const { store, stop } = await listening();
  t.after(stop);
  const close = store.addStep({ level: 8, onBack: () => {} });
  await settled();
  store.navigate(catalogue);
  close();
  await moved(() => window.history.back());
  await settled();
  let go;
  let asked;
  const release = store.guardLeave((move, to) => {
    go = move;
    asked = to;
    return false;
  });
  await moved(() => window.history.forward());
  await settled();
  await settled();
  assert.deepEqual(asked, catalogue);
  assert.equal(window.location.pathname, '/g/garden-a');
  release();
  await moved(go);
  await settled();
  assert.equal(window.location.pathname, '/catalogue');
});

test('a held Forward let through after the prompt got its own entry still goes to its page', async (t) => {
  window.history.replaceState(null, '', '/g/garden-a');
  const { store, stop } = await listening();
  t.after(stop);
  store.navigate(catalogue);
  await moved(() => window.history.back());
  let go;
  let close;
  const release = store.guardLeave((move) => {
    go = move;
    close = store.addStep({ level: 8, onBack: () => {} });
    return false;
  });
  await moved(() => window.history.forward());
  await settled();
  window.dispatchEvent(new window.MouseEvent('click'));
  await settled();
  assert.equal(window.history.state.mycoStep, 1, 'the prompt has its entry, where the page ahead was');
  release();
  close();
  go();
  store.navigate({ ...garden, page: 'drafts' }, 'replace');
  await settled();
  await settled();
  assert.equal(window.location.pathname, '/catalogue');
  await moved(() => window.history.back());
  await settled();
  assert.equal(window.location.pathname, '/g/garden-a/drafts', 'a place taken on the way stays on the page it was for');
});

test('an entry made by someone else gets the next number, and the place stays the same', async (t) => {
  window.history.replaceState(null, '', '/g/garden-a#access_token=abc');
  const { store, stop } = await listening();
  t.after(stop);
  const place = store.getSnapshot();
  // The sign-in library empties the part after `#` once it has read it, which adds an entry.
  await moved(() => {
    window.location.hash = '';
  });
  assert.equal(window.history.state.mycoIndex, 1);
  assert.equal(store.getSnapshot(), place);
});

test('the address of the password link is left as it is', async (t) => {
  window.history.replaceState(null, '', '/password#access_token=abc&type=recovery');
  const { store, stop } = await listening();
  t.after(stop);
  assert.deepEqual(store.getSnapshot(), { screen: 'password' });
  assert.equal(window.location.href, 'http://localhost/password#access_token=abc&type=recovery');
});

test('a store nobody listens to no longer follows Back', async () => {
  const { store, heard, stop } = await listening();
  store.navigate(garden);
  stop();
  await moved(() => window.history.back());
  assert.equal(heard.count, 1);
});
