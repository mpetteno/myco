/*
 * The line under the workspace header's title: which day is shown, written as a person reads it,
 * and nothing the title already says.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { headerSubtitle, createI18n } = await loadModule('tests/unit/garden-workspace/header-text-modules.ts', 'header');

after(cleanupModules);

const today = '2026-12-23';

// The header's data of a garden shown on `today`, with what a test changes.
const data = (changes) => ({
  page: 'actualState',
  gardenName: 'Kitchen garden',
  today,
  shownState: { kind: 'recorded', date: today },
  draftListShown: false,
  ...changes,
});

const subtitle = (changes, language = 'en', context = {}) =>
  headerSubtitle(data(changes), context, createI18n(language));

test('the header writes its days as a person reads them', { todo: 'red: 2026-12-23' }, () => {
  assert.equal(subtitle({}), 'Current state · Dec 23, 2026');
  assert.equal(subtitle({}, 'it'), 'Stato attuale · 23 dic 2026');
  assert.equal(
    subtitle({ shownState: { kind: 'planned', date: '2027-05-01', activity: { title: 'Sow peas' } } }),
    'Planned · May 1, 2027 · Sow peas',
  );
  assert.equal(
    subtitle({ correction: { record: { date: '2026-05-03', title: 'Sowing' } } }, 'it'),
    'Correzione della registrazione · 3 mag 2026',
  );
});

test("a draft's header does not repeat the name its title shows", { todo: 'red: the name twice' }, () => {
  const draft = { title: 'Spring plan', createdAt: '2026-12-20T12:00:00Z' };
  assert.equal(subtitle({ page: 'drafts', draft }), 'Draft · Created Dec 20, 2026');
  assert.equal(subtitle({ page: 'drafts', draft }, 'it'), 'Bozza · Creata il 20 dic 2026');
});
