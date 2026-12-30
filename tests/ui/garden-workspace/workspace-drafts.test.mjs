/*
 * The garden's drafts as the workspace reads them: the list through the store, read when the
 * garden opens, on Refresh and when the window gets its focus back once the list is a minute
 * old; a failure kept as the app's error, worded where it shows. A draft the address names
 * opens on the list's first answer, also when that answer comes from Try again.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  change,
  click,
  coverPlan,
  draft,
  editDraft,
  f,
  field,
  garden,
  AppShell,
  h,
  I18nProvider,
  inspectAction,
  move,
  open,
  record,
  root,
  startAt,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

const TODAY = new Date(2026, 11, 10, 12, 0);
const MINUTE_MS = 60_000;

// The person comes back from another window.
const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

const laterThanFresh = (t) => t.mock.timers.setTime(Date.now() + MINUTE_MS + 1);

const chooser = () => visible('section[aria-labelledby="garden-draft-heading"]')[0];

const listed = () => [...document.getElementById('garden-draft-choice').options].map((option) => option.textContent);

const heading = () => visible('[data-page-header] h1')[0].textContent;

// A read held until `release`, as a slow connection holds it.
function held() {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  return { gate, release: () => act(async () => release()) };
}

async function openDrafts(t, options = {}) {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  await open({ drafts: [draft(), draft('draft-b', 'Autumn')], ...options });
  await switchPage('drafts');
}

test('a focus right after the garden opens reads the drafts nothing again', async (t) => {
  await openDrafts(t);
  const before = f().draftListReads;
  assert.ok(before > 0, 'the garden read its drafts when it opened');
  await focusWindow();
  assert.equal(f().draftListReads, before);
});

test('a draft renamed in another tab shows renamed in the list after a focus, once the list is a minute old', async (t) => {
  await openDrafts(t);
  const before = f().draftListReads;
  f().drafts[1].title = 'Late autumn';
  laterThanFresh(t);
  await focusWindow();
  assert.equal(f().draftListReads, before + 1);
  assert.ok(
    listed().some((text) => text.includes('Late autumn')),
    listed().join(', '),
  );
});

test('a draft closed in another tab leaves the open list after a focus, once the list is a minute old', async (t) => {
  await openDrafts(t);
  f().drafts[1].closedAt = '2026-12-09T00:00:00Z';
  laterThanFresh(t);
  await focusWindow();
  assert.ok(!listed().some((text) => text.includes('Autumn')), listed().join(', '));
  await click('Closed drafts');
  assert.ok(
    listed().some((text) => text.includes('Autumn')),
    listed().join(', '),
  );
});

test('the open draft closed in another tab stays in the editor after a focus', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  await open({ drafts: [draft(), draft('draft-b', 'Autumn')] });
  await editDraft('draft-b');
  const before = f().draftListReads;
  f().drafts[1].closedAt = '2026-12-09T00:00:00Z';
  laterThanFresh(t);
  await focusWindow();
  assert.equal(f().draftListReads, before + 1);
  assert.match(heading(), /Autumn/);
});

test('a failed read of the drafts says why in the language the person switches to', async (t) => {
  await openDrafts(t, {
    draftListLoad: async () => {
      throw Error('Could not load drafts');
    },
  });
  assert.match(chooser().querySelector('[role="alert"]').textContent, /Check your connection/);
  await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(AppShell))));
  assert.match(chooser().querySelector('[role="alert"]').textContent, /Connessione non riuscita/);
});

test("a draft's address opens that draft once Try again answers after the list's first read failed", async () => {
  startAt('/g/garden-a/drafts/draft-b');
  await open({
    drafts: [draft(), draft('draft-b', 'Autumn')],
    draftListLoad: async () => {
      throw Error('Could not load drafts');
    },
  });
  assert.match(chooser().querySelector('[role="alert"]').textContent, /Check your connection/);
  f().draftListLoad = undefined;
  await click('Try again');
  assert.match(visible('[data-page-header] h1')[0].textContent, /Autumn/);
  assert.equal(window.location.pathname, '/g/garden-a/drafts/draft-b');
});

test("a draft's address opens that draft once the store's own read on a focus answers after the first read failed", async () => {
  startAt('/g/garden-a/drafts/draft-b');
  await open({
    drafts: [draft(), draft('draft-b', 'Autumn')],
    draftListLoad: async () => {
      throw Error('Could not load drafts');
    },
  });
  assert.match(chooser().querySelector('[role="alert"]').textContent, /Check your connection/);
  f().draftListLoad = undefined;
  await focusWindow();
  assert.match(visible('[data-page-header] h1')[0].textContent, /Autumn/);
  assert.equal(window.location.pathname, '/g/garden-a/drafts/draft-b');
});

test("a draft copied while the list's first read is still running shows in the list", async () => {
  const first = held();
  let reads = 0;
  await open({
    records: [record('old', '2026-01-01', { ...garden, beds: [{ ...garden.beds[0], xCm: 225 }] })],
    drafts: [draft()],
    draftListLoad: async () => {
      if (reads++ > 0) return;
      // The first read answers with the drafts as they were when it started, before the copy.
      const started = structuredClone(f().drafts);
      await first.gate;
      const now = f().drafts;
      f().drafts = started;
      setTimeout(() => {
        if (f().drafts === started) f().drafts = now;
      }, 0);
    },
  });
  await inspectAction('New draft from this version');
  await change(field('Draft name'), 'From history');
  await submit();
  await first.release();
  await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
  await click('Choose draft');
  assert.ok(
    listed().some((text) => text.includes('From history')),
    listed().join(', '),
  );
});

// Autumn was made after Spring.
const laterDraft = (values = {}) => ({ ...draft('draft-b', 'Autumn'), createdAt: '2026-11-20T12:00:00Z', ...values });

test('a save of a draft has the list read again when an open draft was made after it', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  await open({ drafts: [draft(), laterDraft()] });
  await editDraft();
  const before = f().draftListReads;
  await move(50);
  assert.equal(f().draftListReads, before + 1);
});

test('a save of a draft reads the list no more when every later draft is closed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: TODAY });
  await open({ drafts: [draft(), laterDraft({ closedAt: '2026-12-09T00:00:00Z' })] });
  await editDraft();
  const before = f().draftListReads;
  await move(50);
  assert.equal(f().draftListReads, before);
});

test('a draft names in one line the areas changed in an earlier draft that have no room in it, until it is saved', async () => {
  const [area] = coverPlan([]).areas;
  const missedAreas = [{ title: 'Spring', bedId: 'bed-a', area }];
  await open({ drafts: [draft(), laterDraft({ missedAreas })] });
  const line = () => visible('p').find((item) => item.textContent.startsWith('Changed in Spring'));
  await switchPage('drafts');
  assert.equal(line(), undefined, 'the list of drafts does not name them');
  await editDraft('draft-b');
  assert.match(line().textContent, /no room for it here: .*Herbs.*Cover/);
  assert.equal(line().getAttribute('role'), null);
  await move(50);
  assert.equal(line(), undefined);
});

test('Try again after a failed read of the drafts says it is loading while it reads', async () => {
  await open({
    drafts: [draft(), draft('draft-b', 'Autumn')],
    draftListLoad: async () => {
      throw Error('Could not load drafts');
    },
  });
  await switchPage('drafts');
  const again = held();
  f().draftListLoad = () => again.gate;
  await click('Try again');
  // What shows while it reads: the read answers before the checks, so a failed one holds nothing.
  const reading = chooser().textContent;
  const alert = chooser().querySelector('[role="alert"]');
  await again.release();
  assert.match(reading, /Loading drafts/);
  assert.equal(alert, null);
  assert.ok(
    listed().some((text) => text.includes('Autumn')),
    listed().join(', '),
  );
});

test('the address follows Drafts once the person leaves while the draft it named waits to open', async () => {
  startAt('/g/garden-a/drafts/draft-b');
  await open({
    drafts: [draft(), draft('draft-b', 'Autumn')],
    draftListLoad: async () => {
      throw Error('Could not load drafts');
    },
  });
  assert.equal(window.location.pathname, '/g/garden-a/drafts/draft-b');
  await switchPage('actualState');
  assert.equal(window.location.pathname, '/g/garden-a');
  // Coming back opens the list of drafts, as it does over an open draft: the address follows it.
  await switchPage('drafts');
  assert.equal(window.location.pathname, '/g/garden-a/drafts');
  f().draftListLoad = undefined;
  await click('Try again');
  assert.ok(
    listed().some((text) => text.includes('Autumn')),
    listed().join(', '),
  );
});
