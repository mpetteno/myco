/*
 * A garden's calendar subscription, with a stand-in calendar-sync repository: what each
 * button sends, what the sheet says after it, and how it recovers from a failed load.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { offline } from '../../support/stand-ins/fixture.ts';
import { workspaceFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement as h, queries, render } from '../../support/ui/dom.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

const m = await loadModule('tests/ui/calendar/subscription-modules.ts', 'calendar-subscription', {
  plugins: [standInPlugin()],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const everyType = [
  'layout',
  'planting',
  'mulch',
  'care',
  'harvest',
  'other',
  'seedbed_sowing',
  'transplant',
  'composter',
  'seedbed_loss',
  'seedbed_discard',
];

const feed = (values = {}) => ({
  feedId: 'feed-1',
  token: 'token-1',
  statuses: ['planned'],
  activityTypes: everyType,
  ...values,
});

async function open(values = {}) {
  const data = workspaceFixture({ calendarSyncRequests: [], ...values });
  globalThis.__fixture = data;
  await render(
    h(
      m.I18nProvider,
      { locale: 'en' },
      inWorkspace(m, h(m.CalendarSync, { gardenId: 'garden-1', gardenName: 'Home', onClose() {} })),
    ),
  );
  await act(tick);
  return data;
}

const text = () => document.body.textContent;

// A button of the dialog on top: a question asked over the sheet covers the sheet's own buttons.
const button = (label) =>
  [...[...document.querySelectorAll('dialog[open]')].at(-1).querySelectorAll('button')].find(
    (item) => item.textContent.trim() === label,
  );

const box = (label) =>
  [...document.querySelectorAll('label')].find((item) => item.textContent.trim() === label).querySelector('input');

async function click(element) {
  await act(async () => element.click());
  await act(tick);
}

// What each change asked for. The reads are left out: the first load, and the read each change is followed by.
const changes = (data) => data.calendarSyncRequests.filter(({ action }) => action !== 'load');

test('while the subscription loads, the sheet says so', async () => {
  let release;
  await open({ calendarSyncGate: () => new Promise((resolve) => (release = resolve)) });
  assert.match(text(), /Loading calendar…/);
  assert.equal(button('Enable sync'), undefined);
  await act(async () => release());
});

test('a garden with no feed offers to enable it with planned work of every type', async () => {
  const data = await open({ calendarSubscription: null });
  await click(button('Enable sync'));
  assert.deepEqual(changes(data), [
    {
      gardenId: 'garden-1',
      action: 'save',
      expectedFeedId: undefined,
      statuses: ['planned'],
      activityTypes: everyType,
    },
  ]);
});

test('saving a feed sends its id and the edited filters, and says it is saved', async () => {
  const data = await open({ calendarSubscription: feed() });
  await click(box('Completed'));
  await click(button('Save sync settings'));
  assert.deepEqual(changes(data), [
    {
      gardenId: 'garden-1',
      action: 'save',
      expectedFeedId: 'feed-1',
      statuses: ['planned', 'completed'],
      activityTypes: everyType,
    },
  ]);
  assert.match(text(), /Sync settings saved\./);
});

test('with no status chosen the feed cannot be saved', async () => {
  await open({ calendarSubscription: feed() });
  await click(box('Planned'));
  assert.equal(button('Save sync settings').disabled, true);
});

test('Clear activity types unticks every type, and Select all activity types ticks them again', async () => {
  const data = await open({ calendarSubscription: feed() });
  const types = () =>
    [...button('Save sync settings').form.querySelectorAll('fieldset')[1].querySelectorAll('input')].map(
      (item) => item.checked,
    );
  assert.equal(types().length, everyType.length);
  assert.ok(types().every(Boolean));
  await click(button('Clear activity types'));
  assert.ok(!types().some(Boolean));
  // With no type the feed cannot be saved, and the press itself sent nothing.
  assert.equal(button('Save sync settings').disabled, true);
  await click(button('Select all activity types'));
  assert.ok(types().every(Boolean));
  assert.equal(button('Clear activity types').type, 'button');
  assert.deepEqual(changes(data), []);
});

test('Reset link sends nothing until it is confirmed', async () => {
  const data = await open({ calendarSubscription: feed() });
  await click(button('Reset link'));
  assert.deepEqual(changes(data), []);
  assert.match(text(), /Cancel/);
});

test('a confirmed reset sends the feed id', async () => {
  const data = await open({ calendarSubscription: feed() });
  await click(button('Reset link'));
  await click(button('Reset link'));
  assert.deepEqual(
    changes(data).map(({ action, expectedFeedId }) => ({ action, expectedFeedId })),
    [{ action: 'reset', expectedFeedId: 'feed-1' }],
  );
});

test('a confirmed disable returns the sheet to Enable sync', async () => {
  await open({ calendarSubscription: feed() });
  await click(button('Disable sync'));
  await click(button('Disable sync'));
  assert.ok(button('Enable sync'));
  assert.equal(button('Copy subscription link'), undefined);
});

test('a disabled feed offers planned work again, whatever it synced before', async () => {
  await open({ calendarSubscription: feed({ statuses: ['completed'] }) });
  await click(button('Disable sync'));
  await click(button('Disable sync'));
  assert.deepEqual([box('Planned').checked, box('Completed').checked], [true, false]);
});

// Makes the clipboard take or refuse what is written to it, and returns what it took.
function clipboard(works) {
  const written = [];
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      async writeText(value) {
        if (!works) throw new Error('Denied');
        written.push(value);
      },
    },
  });
  return written;
}

test('Copy puts the feed link on the clipboard and says so', async () => {
  const written = clipboard(true);
  await open({ calendarSubscription: feed() });
  await click(button('Copy subscription link'));
  assert.deepEqual(written, ['https://fixture.supabase.co/functions/v1/calendar-sync/token-1.ics']);
  assert.match(text(), /Subscription link copied\./);
});

test('the line that says a link was copied is there before it, and is written again by a second copy', async () => {
  clipboard(true);
  await open({ calendarSubscription: feed() });
  const line = [...document.querySelectorAll('[role="status"]')].find((item) => !item.textContent);
  assert.ok(line, 'an empty status line waits in the sheet');
  const said = [];
  const watch = new window.MutationObserver(() => said.push(line.textContent));
  watch.observe(line, { childList: true, characterData: true, subtree: true });
  await click(button('Copy subscription link'));
  await click(button('Copy subscription link'));
  watch.disconnect();
  assert.deepEqual(said, ['Subscription link copied.', '', 'Subscription link copied.']);
});

test('the field with the link has a name of its own', async () => {
  clipboard(false);
  await open({ calendarSubscription: feed() });
  await click(button('Copy subscription link'));
  assert.ok(document.querySelector('input[aria-label="Subscription link"]'));
});

test('when the clipboard refuses, the link is shown in a field to copy by hand', async () => {
  clipboard(false);
  await open({ calendarSubscription: feed() });
  await click(button('Copy subscription link'));
  const field = document.querySelector('input[aria-label="Subscription link"]');
  assert.equal(field?.value, 'https://fixture.supabase.co/functions/v1/calendar-sync/token-1.ics');
});

test('a failed load says so and Reload reads the subscription again', async () => {
  let failing = true;
  const data = await open({
    calendarSubscription: feed(),
    calendarSyncGate: () => {
      if (failing) throw unavailable;
    },
  });
  assert.match(text(), /Could not load or update this subscription/);
  failing = false;
  await click(button('Reload sync settings'));
  assert.equal(data.calendarSyncRequests.length, 2);
  assert.ok(button('Save sync settings'));
  assert.doesNotMatch(text(), /Could not load/);
});

// The function's answer when it could not reach the database: a failure with no words of its own.
const unavailable = { message: 'Edge Function returned a non-2xx status code', status: 503 };

// The function refuses each save with `status`; loads and other changes go through.
const refuseSaves = (status) => () => {
  if (globalThis.__fixture.calendarSyncRequests.at(-1).action === 'save') throw { message: 'refused', status };
};

test('a save refused because the feed changed since it was loaded says so and reads the feed again', async () => {
  const data = await open({ calendarSubscription: feed(), calendarSyncGate: refuseSaves(409) });
  await click(box('Completed'));
  await click(button('Save sync settings'));
  assert.match(text(), /This feed changed after it was loaded\. It now shows as it is\./);
  assert.deepEqual(
    data.calendarSyncRequests.map((request) => request.action),
    ['load', 'save', 'load'],
  );
  assert.equal(box('Completed').checked, false);
});

test('a save refused because the garden is gone says it is no longer available', async () => {
  await open({ calendarSubscription: feed(), calendarSyncGate: refuseSaves(403) });
  await click(button('Save sync settings'));
  assert.match(text(), /This is no longer available, or your access to the garden was removed\./);
});

test('a refused save whose read again gets no answer says the connection failed, not that it shows the feed', async () => {
  const data = await open({
    calendarSubscription: feed(),
    calendarSyncGate: () => {
      const requests = globalThis.__fixture.calendarSyncRequests;
      if (requests.at(-1).action === 'save') throw { message: 'refused', status: 409 };
      if (requests.length > 1) throw offline;
    },
  });
  await click(button('Save sync settings'));
  assert.deepEqual(
    data.calendarSyncRequests.map((request) => request.action),
    ['load', 'save', 'load'],
  );
  assert.deepEqual(alerts(), ['Could not connect. Check your connection and try again.Reload sync settings']);
});

// Moves the clock on by `ms` while `work` runs: the feed read is then older than the app trusts it.
async function later(ms, work) {
  const now = Date.now;
  const base = now();
  Date.now = () => base + ms;
  try {
    await work();
  } finally {
    Date.now = now;
  }
}

// The window gets its focus back, as when the person returns from their calendar app.
async function focus() {
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  await act(tick);
}

const alerts = () => [...document.querySelectorAll('[role="alert"]')].map((item) => item.textContent);

test('a read the app makes on its own that fails keeps the feed on screen and says nothing', async () => {
  let failing = false;
  const data = await open({
    calendarSubscription: feed(),
    calendarSyncGate: () => {
      if (failing) throw offline;
    },
  });
  await click(box('Completed'));
  failing = true;
  await later(2 * 60_000, focus);
  assert.equal(data.calendarSyncRequests.length, 2);
  assert.deepEqual(alerts(), []);
  assert.equal(box('Completed').checked, true);
  assert.equal(button('Save sync settings').disabled, false);
});

test('a read that started before a change gives way to the read the change asks for', async () => {
  let release;
  let holding = false;
  const data = await open({
    calendarSubscription: feed(),
    calendarSyncGate: () => {
      if (holding && globalThis.__fixture.calendarSyncRequests.at(-1).action === 'load')
        return new Promise((resolve) => (release = resolve));
    },
  });
  holding = true;
  await later(2 * 60_000, async () => {
    await focus();
    assert.ok(release, 'a read of the feed is on its way');
    // Only that read waits: the one the save asks for answers at once.
    holding = false;
    await click(box('Completed'));
    await click(button('Save sync settings'));
    // The read saw the feed as it was before the save, and answers after it.
    const saved = data.calendarSubscription;
    data.calendarSubscription = feed();
    await act(async () => release());
    await act(tick);
    data.calendarSubscription = saved;
  });
  assert.match(text(), /Sync settings saved\./);
  assert.equal(box('Completed').checked, true);
  assert.deepEqual(queries().getQueryData(['garden', 'garden-1', 'calendarFeed']).statuses, ['planned', 'completed']);
  assert.deepEqual(
    data.calendarSyncRequests.map((request) => request.action),
    ['load', 'load', 'save', 'load'],
    'the feed is read again once the save has answered',
  );
});

test('while Reload reads the feed again, the sheet waits for it', async () => {
  let release;
  const data = await open({
    calendarSubscription: feed(),
    calendarSyncGate: () => {
      const requests = globalThis.__fixture.calendarSyncRequests;
      if (requests.at(-1).action === 'save') throw unavailable;
      if (requests.length > 2) return new Promise((resolve) => (release = resolve));
    },
  });
  await click(button('Save sync settings'));
  await click(button('Reload sync settings'));
  assert.deepEqual(
    data.calendarSyncRequests.map((request) => request.action),
    ['load', 'save', 'load'],
  );
  assert.equal(button('Save sync settings').disabled, true);
  // The box is held by its fieldset.
  assert.equal(box('Completed').matches(':disabled'), true);
  await act(async () => release());
  await act(tick);
  assert.equal(button('Save sync settings').disabled, false);
  assert.deepEqual(alerts(), []);
});

test('a load with no answer says the connection failed', async () => {
  await open({
    calendarSubscription: feed(),
    calendarSyncGate: () => {
      throw offline;
    },
  });
  assert.match(text(), /Could not connect\. Check your connection and try again\./);
  assert.ok(button('Reload sync settings'));
});
