/*
 * The garden's drafts as the workspace reads them: the list through the store, read when the
 * garden opens, on Refresh and when the window gets its focus back once the list is a minute
 * old; a failure kept as the app's error, worded where it shows.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  draft,
  f,
  GardensWorkspace,
  h,
  I18nProvider,
  open,
  root,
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

test(
  'a draft renamed in another tab shows renamed in the list after a focus, once the list is a minute old',
  { todo: 'red: the draft list is not read on focus (Stage 6)' },
  async (t) => {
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
  },
);

test(
  'a failed read of the drafts says why in the language the person switches to',
  { todo: 'red: the list keeps its failure as English text (Stage 6)' },
  async (t) => {
    await openDrafts(t, {
      draftListLoad: async () => {
        throw Error('Could not load drafts');
      },
    });
    assert.match(chooser().querySelector('[role="alert"]').textContent, /Check your connection/);
    await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(GardensWorkspace))));
    assert.match(chooser().querySelector('[role="alert"]').textContent, /Connessione non riuscita/);
  },
);
