import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertNoHistoryWrite, historySnapshot } from '../../support/editor.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  canvasProps,
  act,
  disclosureNote,
  choose,
  click,
  createElement,
  createRoot,
  currentArea,
  latestPlan,
  openBed,
  replacementArea,
  replacementOptions,
  root,
  selectArea,
  setRoot,
  suggestionsPanel,
  useBedEditor,
  layoutEditorFixture,
} from '../../support/ui/layout-editor.mjs';

async function replaceWith(name) {
  const article = [...document.querySelectorAll('article[aria-label]')].find(
    (article) => article.getAttribute('aria-label') === name,
  );
  assert.ok(article, `Missing suggestion ${name}`);
  const target = [...article.querySelectorAll('button')].find((button) => button.textContent === 'Replace this crop');
  assert.ok(target, `Missing replacement action for ${name}`);
  assert.equal(target.disabled, false);
  await act(async () => target.click());
}

test('Suggestions replaces only the chosen entry snapshot and preserves spacing, layout, mulch and Undo/Redo', async () => {
  const area = replacementArea();
  area.mulch = [{ id: 'kept-layer', material: straw }];
  area.clearancesCm = { left: 20 };
  await openBed({ ...bed, areaPlan: patternPlan(area) }, replacementOptions());
  const history = historySnapshot();
  await click('Suggestions');
  assert.equal(document.getElementById('suggestion-component').value, 'a');
  await choose('suggestion-component', 'b');
  assert.equal(globalThis.__fixture.saves.length, 0, 'selecting the advice target is write-free');
  assert.equal(disclosureNote('Crop in this draft', suggestionsPanel()), 'Type B');
  await replaceWith('Type C');
  const updated = structuredClone(latestPlan()),
    expected = structuredClone(patternPlan(area));
  expected.areas[0].pattern.entries[1].plant = {
    id: 'type-c',
    name: 'Type C',
    familyId: 'family-a',
    familyName: 'Family A',
    typeVersion: 1,
    familyVersion: 1,
    borderDistanceCm: 15,
    plantSpacingCm: 50,
    rowSpacingCm: 60,
  };
  assert.deepEqual(updated, expected);
  assert.equal(document.getElementById('suggestion-component').value, 'b');
  assert.match(document.body.textContent, /Retained plant gap/);
  await click('Undo');
  assert.deepEqual(latestPlan(), patternPlan(area));
  await click('Redo');
  assert.deepEqual(latestPlan(), updated);
  assertNoHistoryWrite(history);
  await click('Back to garden');
  await click('Edit bed');
  await selectArea();
  await click('Suggestions');
  assert.equal(currentArea().pattern.entries[1].plant.id, 'type-c', 'replacement survives reopening');
});

test('alternating-row replacement targets one repeated entry and keeps its target through reordering and cultivar replacement', async () => {
  const area = replacementArea('alternating');
  area.rowCount = 3;
  area.pattern.entries = [
    area.pattern.entries[0],
    { ...structuredClone(area.pattern.entries[0]), id: 'second-a' },
    area.pattern.entries[1],
  ];
  await openBed({ ...bed, areaPlan: patternPlan(area) }, replacementOptions());
  await click('Suggestions');
  await choose('suggestion-component', 'second-a');
  await click('Edit area');
  await click('Move entry 2 earlier');
  await click('Suggestions');
  assert.equal(document.getElementById('suggestion-component').value, 'second-a');
  const original = structuredClone(currentArea());
  await replaceWith('Type C · Compact C');
  const updated = currentArea();
  assert.deepEqual(updated.pattern.entries[1], original.pattern.entries[1]);
  assert.deepEqual(updated.pattern.entries[2], original.pattern.entries[2]);
  assert.equal(updated.pattern.entries[0].id, 'second-a');
  assert.equal(updated.pattern.entries[0].plant.cultivarId, 'compact-c');
  assert.equal(updated.pattern.entries[0].plantSpacingCm, original.pattern.entries[0].plantSpacingCm);
  assert.equal(updated.rowCount, 3);
  assert.equal(updated.rowSpacingCm, 40);
});

test('Suggestions explains blocked replacements without saving or changing a mixed pattern', async () => {
  const area = replacementArea(),
    options = replacementOptions();
  options.catalogue.plants[2].borderDistanceCm = 30;
  await openBed({ ...bed, areaPlan: patternPlan(area) }, options);
  await click('Suggestions');
  const article = [...document.querySelectorAll('article')].find(
    (article) => article.getAttribute('aria-label') === 'Type C',
  );
  assert.match(article.textContent, /different plant positions or counts/);
  assert.equal(article.querySelector('button'), null);
  assert.equal(globalThis.__fixture.saves.length, 0);
  assert.deepEqual(canvasProps().plan, patternPlan(area));
});

test('stale component actions cannot replace a changed target, changed pattern, removed entry or converted area', async () => {
  const area = replacementArea('alternating');
  area.rowCount = 3;
  area.pattern.entries = [
    area.pattern.entries[0],
    { ...structuredClone(area.pattern.entries[0]), id: 'second-a' },
    area.pattern.entries[1],
  ];
  const original = patternPlan(area),
    writes = [];
  globalThis.__fixture = layoutEditorFixture({
    ...replacementOptions(),
    saves: [],
    save: async () => {},
    historyEvents: [],
    seedMixtures: [],
  });
  function Harness() {
    const editor = useBedEditor({
      bed: { ...bed, areaPlan: original },
      userId: 'owner-a',
      onSavePlan: (plans) => {
        writes.push(structuredClone(plans));
        return null;
      },
      beforeLeaving: async () => null,
      onBack() {},
      suggestionContext: { gardenId: 'garden-a', enabled: true, revision: 'fixture' },
    });
    globalThis.__componentEditor = editor;
    return null;
  }
  setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(createElement(Harness)));
  const api = () => globalThis.__componentEditor;
  await act(async () => api().draft.setSelectedId(area.id));
  await act(async () => api().selectSuggestionComponent('second-a'));
  const stale = structuredClone(api().suggestions.result.candidates.find((candidate) => candidate.id === 'type-c'));
  const reject = async () => {
    const before = structuredClone(api().draft.plan),
      count = writes.length;
    await act(async () => api().applySuggestion(stale));
    assert.deepEqual(api().draft.plan, before);
    assert.equal(writes.length, count);
    assert.match(api().draft.error, /changed|refreshed/);
  };
  await act(async () => api().selectSuggestionComponent('a'));
  await reject();
  await act(async () => api().selectSuggestionComponent('second-a'));
  await act(async () => api().draft.updateArea(area.id, { rowCount: 4 }));
  await reject();
  await act(async () =>
    api().draft.setPlan({
      ...original,
      areas: [
        {
          ...area,
          pattern: { ...area.pattern, entries: area.pattern.entries.filter((entry) => entry.id !== 'second-a') },
        },
      ],
    }),
  );
  await reject();
  await act(async () => api().draft.changePattern('single', 'a'));
  await reject();
});
