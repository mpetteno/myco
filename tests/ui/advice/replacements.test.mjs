import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertNoHistoryWrite, historySnapshot } from '../../support/editor.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  canvasProps,
  act,
  plannedIdeas,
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
  useBedSuggestions,
  layoutEditorFixture,
} from '../../support/ui/layout-editor.mjs';

async function replaceWith(name) {
  const idea = document.querySelector(`article[aria-label="${name}"]`);
  assert.ok(idea, `Missing suggestion ${name}`);
  const target = [...idea.querySelectorAll('button')].find((button) => button.textContent === 'Replace this crop');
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
  await click('Advice');
  assert.equal(document.getElementById('suggestion-component').value, 'a');
  await choose('suggestion-component', 'b');
  assert.equal(globalThis.__fixture.saves.length, 0, 'selecting the advice target is write-free');
  assert.deepEqual(plannedIdeas(suggestionsPanel()), ['Type B']);
  await replaceWith('Type C');
  const updated = structuredClone(latestPlan()),
    expected = structuredClone(patternPlan(area));
  expected.areas[0].pattern.components[1].crop = {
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
  await click('Advice');
  assert.equal(currentArea().pattern.components[1].crop.id, 'type-c', 'replacement survives reopening');
});

test('alternating-row replacement targets one repeated entry and keeps its target through reordering', async () => {
  const area = replacementArea('alternating');
  area.rowCount = 3;
  area.pattern.components = [
    area.pattern.components[0],
    { ...structuredClone(area.pattern.components[0]), id: 'second-a' },
    area.pattern.components[1],
  ];
  await openBed({ ...bed, areaPlan: patternPlan(area) }, replacementOptions());
  await click('Advice');
  await choose('suggestion-component', 'second-a');
  await selectArea();
  await click('Move crop B earlier');
  await click('Advice');
  assert.equal(document.getElementById('suggestion-component').value, 'second-a');
  const original = structuredClone(currentArea());
  await replaceWith('Type C');
  const updated = currentArea();
  assert.deepEqual(updated.pattern.components[1], original.pattern.components[1]);
  assert.deepEqual(updated.pattern.components[2], original.pattern.components[2]);
  assert.equal(updated.pattern.components[0].id, 'second-a');
  assert.equal(updated.pattern.components[0].crop.id, 'type-c');
  assert.equal(updated.pattern.components[0].crop.cultivarId, undefined);
  assert.equal(updated.pattern.components[0].plantSpacingCm, original.pattern.components[0].plantSpacingCm);
  assert.equal(updated.rowCount, 3);
  assert.equal(updated.rowSpacingCm, 40);
});

test('Suggestions explains blocked replacements without saving or changing a mixed pattern', async () => {
  const area = replacementArea(),
    options = replacementOptions();
  options.catalogue.crops[2].borderDistanceCm = 30;
  await openBed({ ...bed, areaPlan: patternPlan(area) }, options);
  await click('Advice');
  // The crop cannot go in, and its cultivar, which needs less room, is not offered in its place.
  const blocked = document.querySelector('article[aria-label="Type C"]');
  assert.match(blocked.textContent, /different plant positions or counts/);
  assert.equal(blocked.querySelector('button'), null);
  assert.equal(document.querySelector('[aria-label*="Compact C"]'), null);
  assert.equal(globalThis.__fixture.saves.length, 0);
  assert.deepEqual(canvasProps().plan, patternPlan(area));
});

test('stale component actions cannot replace a changed target, changed pattern, removed entry or converted area', async () => {
  const area = replacementArea('alternating');
  area.rowCount = 3;
  area.pattern.components = [
    area.pattern.components[0],
    { ...structuredClone(area.pattern.components[0]), id: 'second-a' },
    area.pattern.components[1],
  ];
  const original = patternPlan(area),
    writes = [];
  globalThis.__fixture = layoutEditorFixture({
    ...replacementOptions(),
    saves: [],
    save: async () => {},
    records: [],
    seedMixtures: [],
  });
  function Harness() {
    const editedBed = { ...bed, areaPlan: original };
    const editor = useBedEditor({
      bed: editedBed,
      onSavePlan: (plans) => {
        writes.push(structuredClone(plans));
        return null;
      },
      beforeLeaving: async () => null,
      onBack() {},
    });
    const suggestions = useBedSuggestions(
      { gardenId: 'garden-a', enabled: true, shown: true },
      {
        bed: editedBed,
        plan: editor.plan.areaPlan,
        selectedId: editor.plan.selectedId,
        componentId: editor.advised.componentId,
        catalogue: editor.catalogues.catalogue,
        mixtures: editor.catalogues.mixtures,
      },
    );
    globalThis.__componentEditor = { ...editor, suggestions: { ...editor.advised, suggestions } };
    return null;
  }
  setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(createElement(Harness)));
  const api = () => globalThis.__componentEditor;
  await act(async () => api().act.selectArea(area.id));
  await act(async () => api().suggestions.selectComponent('second-a'));
  const stale = structuredClone(
    api().suggestions.suggestions.result.candidates.find((candidate) => candidate.id === 'type-c'),
  );
  const reject = async () => {
    const before = structuredClone(api().plan.areaPlan),
      count = writes.length;
    await act(async () => api().suggestions.apply(stale));
    assert.deepEqual(api().plan.areaPlan, before);
    assert.equal(writes.length, count);
    assert.match(api().plan.error, /changed|refreshed/);
  };
  await act(async () => api().suggestions.selectComponent('a'));
  await reject();
  await act(async () => api().suggestions.selectComponent('second-a'));
  await act(async () => api().act.updateArea(area.id, { rowCount: 4 }));
  await reject();
  await act(async () =>
    api().act.updateArea(area.id, {
      pattern: { ...area.pattern, components: area.pattern.components.filter((entry) => entry.id !== 'second-a') },
    }),
  );
  await reject();
  await act(async () => api().act.changePattern('single', 'a'));
  await reject();
});
