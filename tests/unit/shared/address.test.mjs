/*
 * The addresses of the app and the places they name. An address is read into a place and the
 * place written back as the same address; a path the app does not know is "unknown"; and the
 * path kept for the password link is a place of its own, which nothing is written to.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

// Loaded by the first test that needs it.
let loaded;
const address = () => (loaded ??= loadModule('src/shared/navigation/address.ts', 'address'));
after(cleanupModules);

const garden = (page, view, draftId) => ({
  screen: 'garden',
  gardenId: 'garden-a',
  page,
  view,
  ...(draftId ? { draftId } : {}),
});

const places = [
  ['/', { screen: 'start' }],
  ['/catalogue', { screen: 'catalogue' }],
  ['/g/garden-a', garden('inspect', 'layout')],
  ['/g/garden-a/seedbed', garden('inspect', 'seedbed')],
  ['/g/garden-a/drafts', garden('drafts', 'layout')],
  ['/g/garden-a/drafts/draft-a', garden('drafts', 'layout', 'draft-a')],
  ['/g/garden-a/drafts/draft-a/seedbed', garden('drafts', 'seedbed', 'draft-a')],
  ['/g/garden-a/calendar', { screen: 'calendar', gardenId: 'garden-a' }],
];

test(
  'an address is read into its place, and the place is written back as the same address',
  { todo: 'red: the address module is not written yet (Stage 5)' },
  async () => {
    const { parseAddress, addressOf } = await address();
    for (const [path, place] of places) {
      assert.deepEqual(parseAddress(path), place, path);
      assert.equal(addressOf(place), path);
    }
  },
);

test(
  'a path the app does not know is unknown',
  { todo: 'red: the address module is not written yet (Stage 5)' },
  async () => {
    const { parseAddress } = await address();
    const unknown = [
      '/nowhere',
      '/g',
      '/g/garden-a/beds',
      '/g/garden-a/drafts/draft-a/layout',
      '/g/garden-a/drafts/draft-a/seedbed/more',
      '/g/garden-a/calendar/2026',
      '/g//drafts',
      '/catalogue/plants',
      '/password/new',
      '/g/%E0%A4%A',
    ];
    for (const path of unknown) assert.deepEqual(parseAddress(path), { screen: 'unknown' }, path);
  },
);

test(
  'the path of the password link is a place of its own',
  { todo: 'red: the address module is not written yet (Stage 5)' },
  async () => {
    const { parseAddress } = await address();
    assert.deepEqual(parseAddress('/password'), { screen: 'password' });
  },
);

test(
  'a slash at the end names the same place',
  { todo: 'red: the address module is not written yet (Stage 5)' },
  async () => {
    const { parseAddress } = await address();
    assert.deepEqual(parseAddress('/g/garden-a/'), garden('inspect', 'layout'));
    assert.deepEqual(parseAddress('/catalogue/'), { screen: 'catalogue' });
  },
);

test(
  'an id is written so that it stays one part of the path, and is read back as it was',
  { todo: 'red: the address module is not written yet (Stage 5)' },
  async () => {
    const { parseAddress, addressOf } = await address();
    const place = { screen: 'garden', gardenId: 'a b/c', page: 'drafts', view: 'layout', draftId: 'é?#' };
    const path = addressOf(place);
    assert.equal(path, '/g/a%20b%2Fc/drafts/%C3%A9%3F%23');
    assert.deepEqual(parseAddress(path), place);
  },
);

test(
  'a place without a draft drops what only a draft has, and Actual state drops the draft',
  { todo: 'red: the address module is not written yet (Stage 5)' },
  async () => {
    const { addressOf } = await address();
    assert.equal(addressOf(garden('drafts', 'seedbed')), '/g/garden-a/drafts');
    assert.equal(addressOf(garden('inspect', 'seedbed', 'draft-a')), '/g/garden-a/seedbed');
  },
);
