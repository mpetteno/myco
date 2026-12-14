import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import {
  act,
  button,
  choose,
  click,
  currentArea,
  latestPlan,
  mixedOptions,
  openBed,
  replacementArea,
  replacementOptions,
  selectArea,
  type,
} from '../../support/ui/layout-editor.mjs';

async function makeMixed(kind = 'alternating') {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, mixedOptions());
  await choose('row-pattern', kind);
  const second = currentArea().pattern.entries[1];
  await choose(`pattern-${second.id}-crop`, 'type-b');
}

test('mixed controls retain incomplete drafts, autosave complete choices and Undo/Redo keep the plan format', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, mixedOptions());
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await choose('row-pattern', 'alternating');
  assert.equal(globalThis.__editorCanvas.plan.version, 6);
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await click('Back to garden');
  assert.ok(button('Keep editing'));
  await click('Keep editing');
  const second = currentArea().pattern.entries[1];
  await choose(`pattern-${second.id}-crop`, 'type-b');
  const saved = structuredClone(latestPlan());
  assert.equal(saved.version, 6);
  assert.equal(saved.areas[0].pattern.entries[1].plant.id, 'type-b');
  assert.ok(document.querySelector('h1').parentElement.textContent.includes('15'));
  await click('Undo');
  assert.equal(globalThis.__editorFixture.saves.length, 1, 'incomplete pattern is not saved');
  await click('Undo');
  assert.equal(latestPlan().version, 6);
  assert.equal(latestPlan().areas[0].pattern.kind, 'single');
  await click('Redo');
  await click('Redo');
  assert.deepEqual(latestPlan(), saved);
  assert.ok(globalThis.__editorFixture.saves.every((document) => document.beds[0].areaPlan.version === 6));
});

test('entry controls preserve entry IDs while reordering, and add/remove entries as Undo steps', async () => {
  await makeMixed('in-row');
  const first = currentArea().pattern.entries[0],
    second = currentArea().pattern.entries[1];
  await click('Move entry 1 later');
  assert.deepEqual(
    currentArea().pattern.entries.map((entry) => entry.id),
    [second.id, first.id],
  );
  await click('Add crop to sequence');
  const added = currentArea().pattern.entries[2];
  assert.equal(latestPlan().areas[0].pattern.entries.length, 2, 'unset crop stays a draft');
  await choose(`pattern-${added.id}-crop`, 'type-b');
  assert.equal(latestPlan().areas[0].pattern.entries.length, 3);
  await click('Remove entry 3');
  assert.equal(currentArea().pattern.entries.length, 2);
  await click('Undo');
  assert.equal(currentArea().pattern.entries[2].id, added.id);
});

test('mixed pattern conversion reviews the retained crop, cancels safely and restores the arrangement with Undo', async () => {
  await makeMixed();
  const saved = structuredClone(latestPlan());
  await choose('row-pattern', 'single');
  assert.ok(document.querySelector('dialog[open]'));
  await click('Keep mixed pattern');
  assert.deepEqual(latestPlan(), saved);
  await choose('row-pattern', 'single');
  await choose('pattern-retained-crop', currentArea().pattern.entries[1].id);
  await click('Use selected crop');
  assert.equal(currentArea().pattern.kind, 'single');
  assert.equal(currentArea().pattern.plant.id, 'type-b');
  assert.equal(latestPlan().version, 6);
  await click('Undo');
  assert.deepEqual(latestPlan(), saved);
  await choose('area-kind', 'broadcast');
  assert.ok(document.querySelector('dialog[open]'));
  await choose('conversion-retained-crop', currentArea().pattern.entries[1].id);
  await click('Change planting method');
  assert.equal(currentArea().kind, 'broadcast');
  assert.equal(currentArea().sowing.plant.id, 'type-b');
  assert.deepEqual(latestPlan(), saved, 'missing density does not overwrite saved rows');
  await type('broadcast-density', '10');
  assert.equal(latestPlan().areas[0].sowing.plant.id, 'type-b');
  assert.equal(latestPlan().version, 6);
  await click('Undo');
  await click('Undo');
  assert.deepEqual(latestPlan(), saved);
});

test('discarding an incomplete first mixed pattern restores the single crop without saving', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, mixedOptions());
  await choose('row-pattern', 'in-row');
  assert.equal(globalThis.__editorCanvas.plan.version, 6);
  await click('Back to garden');
  await click('Discard and return');
  assert.equal(globalThis.__editorFixture.saves.length, 0);
  await click('Select fixture bed');
  await click('Edit bed');
  await selectArea();
  assert.equal(globalThis.__editorCanvas.plan.version, 6);
  assert.equal(document.getElementById('row-pattern').value, 'single');
});

test('area Copy/Paste controls work without keyboard shortcuts and preserve mixed snapshots through Undo/Redo', async () => {
  const area = patternArea('alternating');
  await openBed({ ...bed, widthCm: 200, areaPlan: patternPlan(area) }, mixedOptions());
  await click('Copy area');
  await click('Paste area');
  const saved = structuredClone(latestPlan());
  assert.equal(saved.areas.length, 2);
  assert.notEqual(saved.areas[1].id, area.id);
  assert.notEqual(saved.areas[1].pattern.entries[0].id, area.pattern.entries[0].id);
  assert.deepEqual(
    saved.areas[1].pattern.entries.map((entry) => entry.plant),
    area.pattern.entries.map((entry) => entry.plant),
  );
  await click('Undo');
  assert.equal(latestPlan().areas.length, 1);
  await click('Redo');
  assert.deepEqual(latestPlan(), saved);
});

test('numeric bed resizing scales mixed areas while retaining snapshots, patterns and clearances', async () => {
  const area = patternArea('alternating', { clearancesCm: { left: 20 } });
  await openBed({ ...bed, widthCm: 200, lengthCm: 300, areaPlan: patternPlan(area) }, mixedOptions());
  await click('Settings');
  await type('bed-width', '300');
  await type('bed-length', '400');
  await click('Save bed');
  const saved = latestPlan().areas[0];
  assert.equal(saved.widthCm, 150);
  assert.equal(saved.lengthCm, 265);
  assert.deepEqual(saved.pattern, area.pattern);
  assert.deepEqual(saved.clearancesCm, { left: 20 });
  assert.deepEqual(globalThis.__editorCanvas.plan.areas[0], saved);
});

test('within-row controls default to Repeat, preserve crop identities, autosave schemes and support Undo/Redo', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, replacementOptions());
  const beforePattern = () => {
    const order = [...document.querySelectorAll('select,input')].map((node) => node.id);
    assert.ok(order.indexOf('planting-area-direction') < order.indexOf('row-pattern'));
    assert.ok(order.indexOf('planting-row-count') < order.indexOf('row-pattern'));
    assert.equal(order.filter((id) => id === 'planting-row-count').length, 1);
    if (currentArea().pattern?.kind !== 'single' && currentArea().pattern) {
      assert.ok(
        order.indexOf('planting-row-spacing') >= 0 &&
          order.indexOf('planting-row-spacing') < order.indexOf('row-pattern'),
      );
      assert.equal(order.filter((id) => id === 'planting-row-spacing').length, 1);
    }
  };
  beforePattern();
  await choose('row-pattern', 'in-row');
  assert.equal(document.getElementById('in-row-sequence').value, 'repeat');
  beforePattern();
  let entries = currentArea().pattern.entries;
  await choose(`pattern-${entries[1].id}-crop`, 'type-b');
  await click('Add crop to sequence');
  entries = currentArea().pattern.entries;
  await choose(`pattern-${entries[2].id}-crop`, 'type-c');
  await type('planting-row-count', '1');
  assert.equal(latestPlan().areas[0].rowCount, 1, 'three crops may use a single row');
  const repeated = structuredClone(latestPlan());
  await choose('in-row-sequence', 'shifted');
  assert.equal(latestPlan().areas[0].pattern.sequence, 'shifted');
  await choose('in-row-sequence', 'mirrored');
  const mirrored = structuredClone(latestPlan());
  assert.deepEqual(mirrored.areas[0].pattern.entries, repeated.areas[0].pattern.entries);
  await click('Undo');
  assert.equal(latestPlan().areas[0].pattern.sequence, 'shifted');
  await click('Undo');
  assert.deepEqual(latestPlan(), repeated);
  await click('Redo');
  await click('Redo');
  assert.deepEqual(latestPlan(), mirrored);
  await click('Move entry 1 later');
  assert.deepEqual(
    currentArea().pattern.entries.map((entry) => entry.id),
    [entries[1].id, entries[0].id, entries[2].id],
  );
  assert.equal(currentArea().pattern.sequence, 'mirrored');
});

test('mixed editor crop swatches match the sequence legend and stay attached to crops through reorder and Undo', async () => {
  const area = replacementArea('in-row');
  await openBed({ ...bed, areaPlan: patternPlan(area) }, replacementOptions());
  const swatches = () =>
    Object.fromEntries(
      currentArea().pattern.entries.map((entry) => [
        entry.plant.id,
        document.getElementById(`pattern-${entry.id}-crop`).closest('li').querySelector('p > span').style
          .backgroundColor,
      ]),
    );
  const before = swatches();
  assert.equal(new Set(Object.values(before)).size, 2);
  const legend = [...document.querySelectorAll('[aria-label="Crop colors"] li')];
  assert.deepEqual(
    legend.map((item) => item.querySelector('span').style.backgroundColor),
    Object.values(before),
  );
  assert.equal(globalThis.__editorFixture.saves.length, 0, 'derived colors never save an upgrade or color preferences');
  await click('Move entry 1 later');
  assert.deepEqual(swatches(), before);
  await choose('in-row-sequence', 'mirrored');
  assert.deepEqual(swatches(), before);
  await click('Undo');
  await click('Undo');
  assert.deepEqual(swatches(), before);
  assert.ok(latestPlan().areas[0].pattern.entries.every((entry) => !('cropColorIndex' in entry)));
});

test('all garden beds share one distinct crop palette in single and mixed editor controls', async () => {
  const mixed = replacementArea('alternating');
  Object.assign(mixed, { widthCm: 300, rowCount: 8 });
  mixed.pattern.entries = Array.from({ length: 8 }, (_, index) => ({
    id: `entry-${index}`,
    plant: {
      ...snapshot,
      id: index ? `extra-${index}` : 'type-a',
      name: index ? `Extra ${index}` : 'Type A',
      borderDistanceCm: 15,
    },
    plantSpacingCm: 30,
  }));
  const other = { ...bed, id: 'other-bed', xCm: 150, widthCm: 300, areaPlan: patternPlan(mixed) };
  const third = {
    ...bed,
    id: 'third-bed',
    yCm: 250,
    areaPlan: areaPlan(rows({ plant: { ...snapshot, id: 'type-b', name: 'Type B' } })),
  };
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { ...mixedOptions(), otherBeds: [other, third] });
  const singleColor = () =>
    [...document.querySelectorAll('aside[aria-label="Areas"] span[aria-hidden="true"][style]')].find(
      (span) => span.style.backgroundColor,
    )?.style.backgroundColor;
  const first = singleColor();
  assert.ok(first);
  await click('Back to garden');
  await act(async () => globalThis.__gardenCanvas.onSelect('other-bed', { activate: false }));
  await click('Edit bed');
  await selectArea();
  const colors = mixed.pattern.entries.map(
    (entry) =>
      document.getElementById(`pattern-${entry.id}-crop`).closest('li').querySelector('p > span').style.backgroundColor,
  );
  assert.equal(new Set(colors).size, 8);
  assert.equal(colors[0], first, 'the same crop retains its color in another bed and pattern');
  await click('Back to garden');
  await act(async () => globalThis.__gardenCanvas.onSelect('third-bed', { activate: false }));
  await click('Edit bed');
  await selectArea();
  assert.equal(new Set([...colors, singleColor()]).size, 9, 'the ninth crop must not reuse the first eight colors');
  assert.equal(globalThis.__editorFixture.saves.length, 0, 'global colors are derived without rewriting the garden');
});
