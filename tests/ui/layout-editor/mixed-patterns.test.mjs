import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { pickCrop } from '../../support/ui/dom.mjs';
import {
  canvasProps,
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
  const second = currentArea().pattern.components[1];
  await pickCrop(`pattern-${second.id}-crop`, 'Type B');
}

test('mixed controls retain incomplete drafts, autosave complete choices and Undo/Redo keep the plan format', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, mixedOptions());
  assert.equal(globalThis.__fixture.saves.length, 0);
  await choose('row-pattern', 'alternating');
  assert.equal(canvasProps().plan.version, 6);
  assert.equal(globalThis.__fixture.saves.length, 0);
  await click('Back to garden');
  assert.ok(button('Keep editing'));
  await click('Keep editing');
  const second = currentArea().pattern.components[1];
  await pickCrop(`pattern-${second.id}-crop`, 'Type B');
  const saved = structuredClone(latestPlan());
  assert.equal(saved.version, 6);
  assert.equal(saved.areas[0].pattern.components[1].crop.id, 'type-b');
  assert.ok(document.querySelector('h1').parentElement.textContent.includes('15'));
  await click('Undo');
  assert.equal(globalThis.__fixture.saves.length, 1, 'incomplete pattern is not saved');
  await click('Undo');
  assert.equal(latestPlan().version, 6);
  assert.equal(latestPlan().areas[0].pattern.kind, 'single');
  await click('Redo');
  await click('Redo');
  assert.deepEqual(latestPlan(), saved);
  assert.ok(globalThis.__fixture.saves.every((document) => document.beds[0].areaPlan.version === 6));
});

test("Reset row spacing takes the widest row spacing of the pattern's crops", async () => {
  const options = mixedOptions();
  options.catalogue.crops[1] = { ...options.catalogue.crops[1], rowSpacingCm: 55 };
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  await choose('row-pattern', 'alternating');
  const second = currentArea().pattern.components[1];
  await pickCrop(`pattern-${second.id}-crop`, 'Type B');
  assert.equal(
    currentArea().rowSpacingCm,
    55,
    'a pattern with no row target takes the widest once every entry has a crop',
  );
  await type('planting-row-spacing', '30');
  assert.equal(currentArea().rowSpacingCm, 30);
  await click('Reset row spacing');
  assert.equal(currentArea().rowSpacingCm, 55);
  assert.equal(document.getElementById('planting-row-spacing').value, '55');
});

test('Reset row spacing leaves the field for a value while an entry has no crop', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, mixedOptions());
  await choose('row-pattern', 'alternating');
  await type('planting-row-spacing', '30');
  assert.equal(currentArea().pattern.components[1].crop.id, '');
  await click('Reset row spacing');
  assert.equal(currentArea().rowSpacingCm, 0);
  assert.equal(document.getElementById('planting-row-spacing').value, '');
});

test('the in-row hint names the plant gap on the grid once every entry has one', async () => {
  await makeMixed('in-row');
  const hint = () => document.body.textContent.match(/largest chosen plant gap.*? apart/)?.[0];
  assert.equal(hint(), 'largest chosen plant gap (30 cm on the 5 cm grid) apart');
  const [first, second] = currentArea().pattern.components;
  await type(`pattern-spacing-${second.id}`, '32');
  assert.equal(hint(), 'largest chosen plant gap (35 cm on the 5 cm grid) apart');
  await type(`pattern-spacing-${first.id}`, '');
  assert.equal(hint(), 'largest chosen plant gap apart');
});

test('each crop of a mixed pattern has its own format, and choosing one leaves its distance', async () => {
  const options = mixedOptions();
  const [typeA, typeB] = options.catalogue.crops;
  options.catalogue.crops = [
    { ...typeA, formats: ['F1'] },
    { ...typeB, formats: ['Standard', 'Organic'] },
  ];
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  await choose('row-pattern', 'in-row');
  const [first, second] = currentArea().pattern.components;
  const format = (entry) => document.getElementById(`pattern-${entry.id}-format`);
  const offered = (entry) => [...format(entry).options].map((option) => option.textContent);
  assert.equal(format(second).disabled, true, 'no crop yet, so no formats');
  await pickCrop(`pattern-${second.id}-crop`, 'Type B');
  await type(`pattern-spacing-${second.id}`, '27');
  assert.deepEqual(offered(first), ['Unspecified format', 'F1']);
  assert.deepEqual(offered(second), ['Unspecified format', 'Standard', 'Organic']);
  await choose(`pattern-${second.id}-format`, 'Organic');
  let [a, b] = latestPlan().areas[0].pattern.components;
  assert.deepEqual(['format' in a.crop, b.crop.format, b.plantSpacingCm], [false, 'Organic', 27]);
  await choose(`pattern-${first.id}-format`, 'F1');
  [a, b] = latestPlan().areas[0].pattern.components;
  assert.deepEqual([a.crop.format, b.crop.format], ['F1', 'Organic']);
  await click('Add crop to sequence');
  const added = currentArea().pattern.components[2];
  assert.equal(added.crop.format, undefined, 'a new entry does not take the first crop’s format');
  await click('Undo');
  await click('Undo');
  assert.equal('format' in latestPlan().areas[0].pattern.components[0].crop, false, 'Undo takes the format back');
});

test('entry controls preserve entry IDs while reordering, and add/remove components as Undo steps', async () => {
  await makeMixed('in-row');
  const first = currentArea().pattern.components[0],
    second = currentArea().pattern.components[1];
  await click('Move crop A later');
  assert.deepEqual(
    currentArea().pattern.components.map((entry) => entry.id),
    [second.id, first.id],
  );
  await click('Add crop to sequence');
  const added = currentArea().pattern.components[2];
  assert.equal(latestPlan().areas[0].pattern.components.length, 2, 'unset crop stays a draft');
  await pickCrop(`pattern-${added.id}-crop`, 'Type B');
  assert.equal(latestPlan().areas[0].pattern.components.length, 3);
  await click('Remove crop C');
  assert.equal(currentArea().pattern.components.length, 2);
  await click('Undo');
  assert.equal(currentArea().pattern.components[2].id, added.id);
});

test('mixed pattern conversion reviews the retained crop, cancels safely and restores the arrangement with Undo', async () => {
  await makeMixed();
  const saved = structuredClone(latestPlan());
  await choose('row-pattern', 'single');
  assert.ok(document.querySelector('dialog[open]'));
  await click('Keep mixed pattern');
  assert.deepEqual(latestPlan(), saved);
  await choose('row-pattern', 'single');
  await choose('pattern-retained-crop', currentArea().pattern.components[1].id);
  await click('Use selected crop');
  assert.equal(currentArea().pattern.kind, 'single');
  assert.equal(currentArea().pattern.crop.id, 'type-b');
  assert.equal(latestPlan().version, 6);
  await click('Undo');
  assert.deepEqual(latestPlan(), saved);
  await choose('area-kind', 'broadcast');
  assert.ok(document.querySelector('dialog[open]'));
  await choose('conversion-retained-crop', currentArea().pattern.components[1].id);
  await click('Change planting method');
  assert.equal(currentArea().kind, 'broadcast');
  assert.equal(currentArea().sowing.crop.id, 'type-b');
  assert.deepEqual(latestPlan(), saved, 'missing density does not overwrite saved rows');
  await type('broadcast-density', '10');
  assert.equal(latestPlan().areas[0].sowing.crop.id, 'type-b');
  assert.equal(latestPlan().version, 6);
  await click('Undo');
  await click('Undo');
  assert.deepEqual(latestPlan(), saved);
});

test('discarding an incomplete first mixed pattern restores the single crop without saving', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, mixedOptions());
  await choose('row-pattern', 'in-row');
  assert.equal(canvasProps().plan.version, 6);
  await click('Back to garden');
  await click('Discard and return');
  assert.equal(globalThis.__fixture.saves.length, 0);
  await click('Select fixture bed');
  await click('Edit bed');
  await selectArea();
  assert.equal(canvasProps().plan.version, 6);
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
  assert.notEqual(saved.areas[1].pattern.components[0].id, area.pattern.components[0].id);
  assert.deepEqual(
    saved.areas[1].pattern.components.map((entry) => entry.crop),
    area.pattern.components.map((entry) => entry.crop),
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
  assert.deepEqual(canvasProps().plan.areas[0], saved);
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
  let components = currentArea().pattern.components;
  await pickCrop(`pattern-${components[1].id}-crop`, 'Type B');
  await click('Add crop to sequence');
  components = currentArea().pattern.components;
  await pickCrop(`pattern-${components[2].id}-crop`, 'Type C');
  await type('planting-row-count', '1');
  assert.equal(latestPlan().areas[0].rowCount, 1, 'three crops may use a single row');
  const repeated = structuredClone(latestPlan());
  await choose('in-row-sequence', 'shifted');
  assert.equal(latestPlan().areas[0].pattern.sequence, 'shifted');
  await choose('in-row-sequence', 'mirrored');
  const mirrored = structuredClone(latestPlan());
  assert.deepEqual(mirrored.areas[0].pattern.components, repeated.areas[0].pattern.components);
  await click('Undo');
  assert.equal(latestPlan().areas[0].pattern.sequence, 'shifted');
  await click('Undo');
  assert.deepEqual(latestPlan(), repeated);
  await click('Redo');
  await click('Redo');
  assert.deepEqual(latestPlan(), mirrored);
  await click('Move crop A later');
  assert.deepEqual(
    currentArea().pattern.components.map((entry) => entry.id),
    [components[1].id, components[0].id, components[2].id],
  );
  assert.equal(currentArea().pattern.sequence, 'mirrored');
});

test('mixed editor crop swatches match the sequence legend and stay attached to crops through reorder and Undo', async () => {
  const area = replacementArea('in-row');
  await openBed({ ...bed, areaPlan: patternPlan(area) }, replacementOptions());
  const swatches = () =>
    Object.fromEntries(
      currentArea().pattern.components.map((entry) => [
        entry.crop.id,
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
  assert.equal(globalThis.__fixture.saves.length, 0, 'derived colors never save an upgrade or color preferences');
  await click('Move crop A later');
  assert.deepEqual(swatches(), before);
  await choose('in-row-sequence', 'mirrored');
  assert.deepEqual(swatches(), before);
  await click('Undo');
  await click('Undo');
  assert.deepEqual(swatches(), before);
  assert.ok(latestPlan().areas[0].pattern.components.every((entry) => !('cropColorIndex' in entry)));
});

test('all garden beds share one distinct crop palette in single and mixed editor controls', async () => {
  const mixed = replacementArea('alternating');
  Object.assign(mixed, { widthCm: 300, rowCount: 8 });
  mixed.pattern.components = Array.from({ length: 8 }, (_, index) => ({
    id: `entry-${index}`,
    crop: {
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
    areaPlan: areaPlan(rows({ crop: { ...snapshot, id: 'type-b', name: 'Type B' } })),
  };
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { ...mixedOptions(), otherBeds: [other, third] });
  // The colour of the dot that stands before a crop's name in the panel of areas.
  const dotColor = (name) =>
    [...document.querySelectorAll('aside[aria-label="Areas"] [aria-hidden="true"]')].find((dot) =>
      dot.parentElement.textContent.startsWith(name),
    )?.style.backgroundColor;
  const first = dotColor(snapshot.name);
  assert.ok(first);
  await click('Back to garden');
  await act(async () => canvasProps('garden').selection.onSelect('other-bed', { openDetails: false }));
  await click('Edit bed');
  await selectArea();
  const colors = mixed.pattern.components.map(
    (entry) =>
      document.getElementById(`pattern-${entry.id}-crop`).closest('li').querySelector('p > span').style.backgroundColor,
  );
  assert.equal(new Set(colors).size, 8);
  assert.equal(colors[0], first, 'the same crop retains its color in another bed and pattern');
  await click('Back to garden');
  await act(async () => canvasProps('garden').selection.onSelect('third-bed', { openDetails: false }));
  await click('Edit bed');
  await selectArea();
  const ninth = dotColor('Type B');
  assert.ok(ninth);
  assert.equal(new Set([...colors, ninth]).size, 9, 'the ninth crop must not reuse the first eight colors');
  assert.equal(globalThis.__fixture.saves.length, 0, 'global colors are derived without rewriting the garden');
});

test('Change planting method letters the crops as the editor does', async () => {
  await makeMixed();
  await choose('area-kind', 'broadcast');
  assert.deepEqual(
    [...document.getElementById('conversion-retained-crop').options].map((option) => option.textContent),
    ['A: Type A', 'B: Type B'],
  );
});

test('alternating rows warn about the distance between rows of the same crop, and name the crop', async () => {
  const [a, b] = patternArea('alternating').pattern.components;
  const wide = { ...b, crop: { ...b.crop, rowSpacingCm: 50 } };
  // Rows A, B, A, B at 15, 40, 60 and 85 cm: 45 cm between the rows of each crop, 20 or 25 cm between neighbours.
  const area = patternArea('alternating', { rowCount: 4, pattern: { kind: 'alternating', components: [a, wide] } });
  await openBed({ ...bed, areaPlan: patternPlan(area) }, mixedOptions());
  assert.match(document.body.textContent, /Gap between rows of Crop b: 45 cm; saved recommendation 50 cm/);
  assert.doesNotMatch(document.body.textContent, /Gap between rows of Crop a/, '45 cm is enough for the 40 cm of A');
  assert.doesNotMatch(document.body.textContent, /Row gap:/, 'neighbouring rows of two crops are not compared');
});

test('a mixed pattern shows the distance between rows for Automatic, or while it has none', async () => {
  await openBed({ ...bed, areaPlan: patternPlan(patternArea('alternating')) }, mixedOptions());
  assert.equal(document.getElementById('planting-row-spacing'), null, 'two rows fill the area whatever their distance');
  await click('Automatic');
  assert.ok(document.getElementById('planting-row-spacing'));
});

test('a crop of alternating rows says how far apart its plants really are', async () => {
  await openBed({ ...bed, areaPlan: patternPlan(patternArea('alternating')) }, mixedOptions());
  assert.match(document.body.textContent, /Actual: 20 cm to 25 cm/);
  assert.match(document.body.textContent, /Actual: 30 cm to 35 cm/);
});
