import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan, component, bed } from '../../support/fixtures/patterns.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/patterns.ts', 'pattern-geometry');
after(cleanupModules);
const preview = (area, size = area) => model.previewAreaPlan(patternPlan(area), size);

test('partially transplanted crops show only completed slots without shifting the pattern', () => {
  for (const kind of ['alternating', 'in-row']) {
    const area = patternArea(kind);
    const full = preview(area);
    const remaining = area.pattern.entries[1];
    const partial = preview({ ...area, pendingTransplantCropKeys: [remaining.plant.id] });
    assert.equal(partial.error, null);
    assert.deepEqual(
      partial.points,
      full.points.filter((point) => point.componentId !== remaining.id),
    );
    assert.deepEqual(
      partial.regions,
      full.regions.filter((region) => region.componentId !== remaining.id),
    );
    assert.deepEqual(
      partial.counts[0].components,
      full.counts[0].components.filter((entry) => entry.componentId !== remaining.id),
    );
  }
});

test('confirmed positions retain their coordinates and only occupied rows count in recorded summaries', () => {
  for (const kind of ['single', 'alternating', 'in-row']) {
    const area = patternArea(kind);
    const full = preview(area);
    const selected = [full.points[0], full.points[2]];
    const partial = preview({ ...area, occupiedPlantPositions: selected.map((point) => point.positionId) });
    assert.deepEqual(partial.points, selected);
    assert.equal(partial.counts[0].plants, 2);
    assert.equal(partial.counts[0].rows, 1);
    assert.ok(
      partial.regions.every((region) =>
        selected.some(
          (point) =>
            point.componentId === region.componentId &&
            point.xCm >= region.xCm &&
            point.xCm <= region.xCm + region.widthCm &&
            point.yCm >= region.yCm &&
            point.yCm <= region.yCm + region.lengthCm,
        ),
      ),
    );
  }
});

test('specification fixtures preserve single rows and generate alternating rows in both orientations', () => {
  for (const direction of ['length', 'width'])
    for (const [kind, rowCount, expected] of [
      ['single', 2, [12]],
      ['alternating', 2, [9, 6]],
      ['alternating', 3, [18, 6]],
    ]) {
      const area = patternArea(kind, {
        rowCount,
        rowDirection: direction,
        ...(direction === 'width' ? { widthCm: 200, lengthCm: 100 } : {}),
      });
      const result = preview(area);
      assert.equal(result.error, null);
      assert.deepEqual(
        result.counts[0].components.map((c) => c.plants),
        expected,
      );
      assert.equal(
        result.points.length,
        expected.reduce((a, b) => a + b),
      );
      assert.ok(result.points.every((point) => point.xCm % 5 === 0 && point.yCm % 5 === 0));
      if (rowCount === 3) assert.equal(result.warnings.filter((w) => w.kind === 'row-spacing').length, 2);
    }
});

test('repeated crops retain entry identity, partial sequence cycles and per-component counts', () => {
  const a = component('a'),
    secondA = { ...structuredClone(a), id: 'second-a' },
    b = component('b');
  const result = preview(
    patternArea('alternating', {
      rowCount: 5,
      widthCm: 200,
      pattern: { kind: 'alternating', entries: [a, secondA, b] },
    }),
  );
  assert.equal(result.error, null);
  assert.deepEqual(
    result.counts[0].components.map((e) => e.plants),
    [18, 18, 6],
  );
  assert.deepEqual(
    result.rowGuides.map((g) => g.componentId),
    ['a', 'second-a', 'b', 'a', 'second-a'],
  );
});

test('occupancy regions partition the footprint and follow translated geometry', () => {
  for (const rowDirection of ['length', 'width']) {
    const area = patternArea('alternating', { rowCount: 3, xCm: 20, yCm: 30, rowDirection });
    const result = preview(area, { widthCm: 200, lengthCm: 300 });
    assert.equal(result.error, null);
    assert.equal(
      result.regions.reduce((n, r) => n + r.widthCm * r.lengthCm, 0),
      20000,
    );
    for (const point of result.points)
      assert.ok(
        result.regions.some(
          (r) =>
            r.componentId === point.componentId &&
            point.xCm >= r.xCm &&
            point.xCm <= r.xCm + r.widthCm &&
            point.yCm >= r.yCm &&
            point.yCm <= r.yCm + r.lengthCm,
        ),
      );
  }
});

test('odd transition gaps, minimums and missing references produce deterministic points and warnings', () => {
  const area = patternArea('in-row');
  area.pattern.entries[0].plantSpacingCm = 25;
  area.pattern.entries[1].plantSpacingCm = 25;
  area.pattern.entries[0].plant.plantSpacingCm = 60;
  const result = preview(area);
  assert.equal(result.error, null);
  assert.ok(result.warnings.some((w) => w.kind === 'transition-spacing'));
  const [first, second] = result.points.filter((p) => p.rowIndex === 0);
  assert.deepEqual([first.componentId, second.componentId], ['a', 'b']);
  assert.equal(second.yCm - first.yCm, 25);
  area.pattern.entries[1].plant.plantSpacingCm = null;
  assert.equal(preview(area).warnings.filter((w) => w.kind === 'transition-spacing').length, 0);
  area.pattern.entries[1].plant.borderDistanceCm = 30;
  area.clearancesCm = { left: 20 };
  assert.ok(preview(area).error);
});

test('malformed patterns, impossible fits and aggregate candidate limits fail without partial geometry', () => {
  for (const modify of [
    (a) => (a.pattern = null),
    (a) => (a.pattern.entries[1].id = 'a'),
    (a) => (a.pattern.entries[1].plant.id = 'crop-a'),
    (a) => (a.pattern.entries[0].plant.typeVersion = 0),
    (a) => (a.pattern.entries[0].plant.cultivarId = 'missing-fields'),
    (a) => (a.pattern.entries[0].plantSpacingCm = 0),
    (a) => (a.pattern.entries[0].extra = 1),
    (a) => (a.rowCount = 1),
    (a) => (a.rowCount = undefined),
    (a) => (a.rowSpacingCm = NaN),
    (a) => (a.plant = {}),
    (a) => (a.clearancesCm = { left: 10 }),
    (a) => (a.widthCm = 25),
  ]) {
    const area = patternArea();
    modify(area);
    const result = preview(area);
    assert.ok(result.error, JSON.stringify(area));
    assert.deepEqual(result.points, []);
  }
  const huge = patternArea('alternating', { widthCm: 10000, lengthCm: 10000, rowCount: null, rowSpacingCm: 5 });
  assert.match(preview(huge).error, /20,000/);
});

test('copying creates fresh IDs and the preview draws the pattern geometry', () => {
  const plan = patternPlan(patternArea('alternating')),
    original = structuredClone(plan),
    copy = model.copyAreaPlan(plan);
  assert.notEqual(copy.areas[0].id, plan.areas[0].id);
  assert.notEqual(copy.areas[0].pattern.entries[0].id, plan.areas[0].pattern.entries[0].id);
  assert.deepEqual(plan, original);
  assert.equal(model.validateAreaPlan(copy, bed), null);
  assert.deepEqual(model.areaPlanFromBed({ ...bed, areaPlan: plan }), plan);
  const preview = model.previewPlanting(plan, bed);
  assert.equal(preview.error, null);
  assert.deepEqual(
    preview.points.map(({ xCm, yCm, componentId }) => ({ xCm, yCm, componentId })),
    model.previewAreaPlan(plan, bed).points.map(({ xCm, yCm, componentId }) => ({ xCm, yCm, componentId })),
  );
});

test(
  'an invalid mulch layer in another area still leaves the row crop in ground history',
  { todo: 'red: one invalid part of a recorded plan hides all its row crops from ground history (Stage 2)' },
  () => {
    const rows = patternArea('single', { id: 'rows' });
    const cover = {
      id: 'cover',
      name: '',
      kind: 'unplanted',
      purpose: 'crop',
      prepared: true,
      xCm: 100,
      yCm: 0,
      widthCm: 100,
      lengthCm: 200,
      mulch: [{ id: 'layer-x', material: { ...straw }, weightPerUnit: -1 }],
    };
    const recorded = { ...bed, widthCm: 200, areaPlan: patternPlan(rows, cover) };
    const garden = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [recorded] };
    const observations = model.groundHistory(
      [{ id: 'event', date: '2026-11-24', order: 1, document: garden }],
      '2026-11-24',
    );
    assert.deepEqual(
      observations.map((observation) => observation.plant.id),
      [rows.pattern.plant.id],
    );
  },
);

test('mixed counts, task quantities, companion guidance and spatial history use every component once', () => {
  const area = patternArea('alternating'),
    plan = patternPlan(area),
    current = { ...bed, areaPlan: plan };
  const recap = model.getGardenRecap([current]);
  assert.equal(recap.totalPlants, 15);
  assert.deepEqual(
    recap.plants.map((plant) => plant.plants),
    [9, 6],
  );
  const garden = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [current] };
  const work = model.generateTaskWork(garden, { bedId: bed.id, activity: 'planting' });
  assert.ok(
    work.workItems.some((item) => item.text.includes('9 Crop a plants') && item.text.includes('row sequence entry 1')),
  );
  assert.ok(
    work.workItems.some((item) => item.text.includes('6 Crop b plants') && item.text.includes('row sequence entry 2')),
  );
  const observations = model.groundHistory(
    [{ id: 'event', date: '2026-11-24', order: 1, document: garden }],
    '2026-11-24',
  );
  assert.equal(observations.length, 2);
  assert.deepEqual(
    observations.map((o) => o.widthCm * o.lengthCm),
    [10000, 10000],
  );
  const rule = {
    id: 'rule',
    version: 1,
    first: { kind: 'plant', id: 'crop-a' },
    second: { kind: 'plant', id: 'crop-b' },
    relationship: 'caution',
    notes: 'Fixture caution',
  };
  const advice = model.planAdvice(plan, { plants: [], families: [], rules: [rule] });
  assert.equal(advice.length, 1);
  assert.equal(advice[0].relationship, 'caution');
  assert.equal(advice[0].firstAreaId, advice[0].secondAreaId);
  assert.equal(advice[0].firstPlant.id, 'crop-a');
  assert.equal(advice[0].secondPlant.id, 'crop-b');
});

test('within-row arrangements repeat, shift or mirror three crops for any row count in both directions', () => {
  const expected = {
    repeat: ['abcabca', 'abcabca', 'abcabca'],
    shifted: ['abcabca', 'bcabcab', 'cabcabc'],
    mirrored: ['abcabca', 'cbacbac', 'abcabca'],
  };
  for (const rowDirection of ['length', 'width'])
    for (const rowCount of [1, 3]) {
      let positions;
      for (const sequence of model.IN_ROW_SEQUENCES) {
        const area = patternArea('in-row', {
          rowCount,
          rowDirection,
          widthCm: rowDirection === 'length' ? 150 : 230,
          lengthCm: rowDirection === 'length' ? 230 : 150,
          pattern: { kind: 'in-row', sequence, entries: [component('a'), component('b'), component('c')] },
        });
        const result = preview(area);
        assert.equal(result.error, null);
        assert.equal(result.points.length, rowCount * 7);
        for (let row = 0; row < rowCount; row++)
          assert.equal(
            result.points
              .filter((point) => point.rowIndex === row)
              .map((point) => point.componentId)
              .join(''),
            expected[sequence][row],
          );
        const coords = result.points.map(({ xCm, yCm }) => ({ xCm, yCm }));
        if (positions) assert.deepEqual(coords, positions);
        else positions = coords;
        assert.equal(
          result.regions.reduce((sum, r) => sum + r.widthCm * r.lengthCm, 0),
          150 * 230,
        );
        for (const point of result.points)
          assert.ok(
            result.regions.some(
              (r) =>
                r.componentId === point.componentId &&
                point.xCm >= r.xCm &&
                point.xCm <= r.xCm + r.widthCm &&
                point.yCm >= r.yCm &&
                point.yCm <= r.yCm + r.lengthCm,
            ),
          );
        for (const count of result.counts[0].components)
          assert.equal(count.plants, result.points.filter((point) => point.componentId === count.componentId).length);
      }
    }
});

test('within-row spacing uses the largest chosen grid gap, complete first cycles, strict schemas and bounded geometry', () => {
  const area = patternArea('in-row', { rowCount: 1 });
  area.pattern.entries[0].plantSpacingCm = 31.1;
  const result = preview(area);
  assert.equal(result.error, null);
  assert.ok(result.points.slice(1).every((point, index) => point.yCm - result.points[index].yCm === 35));
  const short = { ...area, lengthCm: 60 };
  assert.ok(preview(short).error);
  for (const mutation of [
    (a) => delete a.pattern.sequence,
    (a) => (a.pattern.sequence = 'unknown'),
    (a) => (a.pattern.sequence = ['repeat']),
    (a) => (a.pattern.extra = true),
    (a) => (a.pattern.entries[0].extra = 1),
  ]) {
    const invalid = structuredClone(area);
    mutation(invalid);
    assert.ok(preview(invalid).error);
  }
  const large = patternArea('in-row', { widthCm: 10000, lengthCm: 10000, rowCount: null, rowSpacingCm: 5 });
  large.pattern.entries.forEach((entry) => (entry.plantSpacingCm = 5));
  assert.deepEqual(preview(large).points, []);
  assert.match(preview(large).error, /20,000/);
});

test('within-row copy, area/bed resize, splitting, measurements and work/history retain all three arrangements', () => {
  for (const sequence of model.IN_ROW_SEQUENCES) {
    const area = patternArea('in-row', { lengthCm: 300 });
    area.pattern.sequence = sequence;
    const plan = patternPlan(area),
      size = { ...bed, widthCm: 200, lengthCm: 300 },
      original = structuredClone(plan);
    const pasted = model.getPastedArea(area, size, plan);
    assert.ok(pasted);
    assert.equal(pasted.pattern.sequence, sequence);
    assert.deepEqual(
      pasted.pattern.entries.map((entry) => entry.plant),
      area.pattern.entries.map((entry) => entry.plant),
    );
    assert.ok(pasted.pattern.entries.every((entry) => !area.pattern.entries.some((old) => old.id === entry.id)));
    const resized = model.resizePlanAreas(plan, area.id, { ...area, widthCm: 150 }, size);
    assert.ok(resized);
    assert.deepEqual(resized[0].pattern, area.pattern);
    assert.equal(model.resizePlanAreas(plan, area.id, { ...area, lengthCm: 50 }, size), null);
    const split = model.splitPlanArea(plan, area.id, size);
    assert.equal(split.error, undefined);
    assert.equal(split.plan.areas.length, 2);
    assert.ok(split.plan.areas.every((part) => part.pattern.sequence === sequence));
    const source = { ...size, areaPlan: plan };
    const grown = model.resizeBedContents(source, { ...size, widthCm: 300, lengthCm: 450 });
    assert.equal(grown.error, null);
    assert.deepEqual(grown.bed.areaPlan.areas[0].pattern, area.pattern);
    const shrunk = model.resizeBedContents(grown.bed, size);
    assert.equal(shrunk.error, null);
    assert.deepEqual(shrunk.bed.areaPlan, plan);
    const measurements = model.getAreaMeasurements(plan, plan.areas[0], size);
    assert.ok(measurements.some((item) => item.id === 'sequence-gap-1' && item.distanceCm === 30));
    const garden = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [source] };
    assert.ok(
      model
        .generateTaskWork(garden, { bedId: bed.id, activity: 'planting' })
        .workItems.some((item) => item.text.includes(`within-row sequence entry 2 (${sequence})`)),
    );
    const observations = model.groundHistory(
      [{ id: 'event', date: '2026-11-24', order: 1, document: garden }],
      '2026-11-24',
    );
    assert.equal(
      observations.reduce((sum, o) => sum + o.widthCm * o.lengthCm, 0),
      area.widthCm * area.lengthCm,
    );
    assert.deepEqual(plan, original);
  }
});

test('mixed crop colors distinguish all eight selections, including cultivars, and survive reorder, copies and reloads', () => {
  const entries = Array.from({ length: 8 }, (_, i) => component(`entry-${i}`, { plantSpacingCm: 10 }));
  entries[1].plant = { ...entries[0].plant, cultivarId: 'variety', cultivarName: 'Variety', cultivarVersion: 1 };
  for (const kind of ['alternating', 'in-row']) {
    const area = patternArea(kind, { widthCm: 500, lengthCm: 1000, rowCount: 8 });
    area.pattern.entries = entries.map((entry) => structuredClone(entry));
    const plan = patternPlan(area),
      colors = model.patternComponentColors(area.pattern);
    for (const dark of [false, true])
      assert.equal(new Set([...colors.values()].map((index) => model.mixedCropColor(index, dark))).size, 8);
    const preview = model.previewPlanting(plan, area);
    assert.equal(preview.error, null);
    assert.ok(preview.points.every((point) => point.cropColorIndex === colors.get(point.componentId)));
    assert.ok(preview.rowGuides.every((guide) => guide.cropColorIndex !== undefined));
    const reversed = { ...area.pattern, entries: [...area.pattern.entries].reverse() };
    assert.deepEqual(model.patternComponentColors(reversed), colors, 'reordering entries keeps their colors');
    const copied = model.copyAreaPlan(plan).areas[0].pattern;
    assert.deepEqual(
      copied.entries.map((entry) => model.patternComponentColors(copied).get(entry.id)),
      area.pattern.entries.map((entry) => colors.get(entry.id)),
    );
    assert.deepEqual(model.patternComponentColors(JSON.parse(JSON.stringify(area.pattern))), colors);
    const repeated = {
      ...area.pattern,
      entries: [area.pattern.entries[0], { ...area.pattern.entries[0], id: 'repeat' }, area.pattern.entries[1]],
    };
    const repeatedColors = model.patternComponentColors(repeated);
    assert.equal(repeatedColors.get('repeat'), repeatedColors.get(area.pattern.entries[0].id));
    assert.notEqual(repeatedColors.get('repeat'), repeatedColors.get(area.pattern.entries[1].id));
  }
});

test('a garden-wide crop map distinguishes more than eight crops and retains identity across beds, patterns and drafts', () => {
  const beds = Array.from({ length: 3 }, (_, index) => ({
    ...bed,
    id: `bed-${index}`,
    areaPlan: patternPlan(
      patternArea('in-row', {
        lengthCm: 1000,
        pattern: {
          kind: 'in-row',
          sequence: 'repeat',
          entries: Array.from({ length: 8 }, (_, crop) => component(`crop-${index * 8 + crop}`)),
        },
      }),
    ),
  }));
  const identities = model.gardenCropIdentities(beds),
    colors = model.createCropColorMap(identities);
  assert.equal(colors.size, 24);
  for (const dark of [false, true])
    assert.equal(new Set([...colors.values()].map((index) => model.mixedCropColor(index, dark))).size, 24);
  for (const current of beds) {
    const preview = model.previewPlanting(current.areaPlan, { ...current, lengthCm: 1000 }, colors);
    // Individual entries use the same global assignment, even in another pattern.
    for (const entry of current.areaPlan.areas[0].pattern.entries) {
      const single = { kind: 'single', plant: entry.plant, plantSpacingCm: entry.plantSpacingCm };
      assert.equal(
        model.patternComponentColors(single, colors).get('single'),
        colors.get(model.cropColorKey(entry.plant)),
      );
    }
    assert.equal(preview.error, null);
    assert.ok(preview.points.every((point) => point.cropColorIndex === colors.get(model.cropColorKey(point.plant))));
  }
  const first = identities[0],
    cultivar = { ...first, cultivarId: 'special' };
  const extended = model.createCropColorMap([first, cultivar, component('new').plant], colors);
  for (const [key, index] of colors)
    assert.equal(extended.get(key), index, 'a draft must not recolor the rest of the garden');
  assert.notEqual(extended.get(model.cropColorKey(first)), extended.get(model.cropColorKey(cultivar)));
  assert.deepEqual(model.createCropColorMap(model.gardenCropIdentities([...beds].reverse())), colors);
});

test('editor area gaps sum both actual borders and intervening space without changing clearance fields', () => {
  for (const direction of ['length', 'width'])
    for (const space of [0, 10]) {
      const first = patternArea('single', {
        widthCm: 100,
        lengthCm: 200,
        rowDirection: direction,
        rowCount: 2,
        rowSpacingCm: 70,
      });
      const second = patternArea('single', {
        id: 'other',
        xCm: 100 + space,
        widthCm: 100,
        lengthCm: 200,
        rowDirection: direction,
        rowCount: 2,
        rowSpacingCm: 50,
      });
      if (direction === 'width') {
        Object.assign(first, { widthCm: 200, lengthCm: 100 });
        Object.assign(second, { xCm: 0, yCm: 100 + space, widthCm: 200, lengthCm: 100 });
      }
      const size = {
          widthCm: direction === 'length' ? 200 + space : 200,
          lengthCm: direction === 'length' ? 200 : 200 + space,
        },
        plan = patternPlan(first, second),
        rows = plan;
      const guide = model.getEditorAreaMeasurements(rows, rows.areas[0], size).find((item) => item.kind === 'area-gap');
      assert.ok(guide);
      assert.equal(guide.distanceCm, 40 + space);
      const reverse = model
        .getEditorAreaMeasurements(rows, rows.areas[1], size)
        .find((item) => item.kind === 'area-gap');
      assert.equal(reverse.distanceCm, guide.distanceCm);
      const borders = model.actualClearances(model.getAreaMeasurements(rows, rows.areas[0], size), rows.areas[0]);
      assert.equal(borders[direction === 'length' ? 'right' : 'bottom'], 15);
      assert.equal(
        model
          .visibleAreaMeasurements([
            ...model.getEditorAreaMeasurements(rows, rows.areas[0], size),
            ...Array.from({ length: 8 }, (_, i) => ({
              ...guide,
              id: `many-${i}`,
              kind: 'plant-gap',
              distanceCm: 10 + i,
            })),
          ])
          .filter((item) => item.kind === 'area-gap').length,
        1,
      );
    }
});

test('area gap guides handle end-to-end mixed rows, partial shared edges and non-row blockers', () => {
  const first = patternArea('in-row', { widthCm: 100, lengthCm: 100, rowCount: 1 });
  first.pattern.entries.forEach((entry) => (entry.plantSpacingCm = 35));
  const second = patternArea('single', { id: 'second', yCm: 100, widthCm: 100, lengthCm: 100, rowCount: 1 });
  second.pattern.plantSpacingCm = 50;
  const plan = patternPlan(first, second),
    rows = plan,
    size = { widthCm: 200, lengthCm: 250 };
  assert.equal(
    model.getEditorAreaMeasurements(rows, rows.areas[0], size).find((item) => item.kind === 'area-gap').distanceCm,
    40,
  );
  const third = { ...structuredClone(second), id: 'third', xCm: 50, yCm: 100, widthCm: 50 };
  second.widthCm = 50;
  const partialRows = patternPlan(first, second, third);
  assert.equal(
    model.getEditorAreaMeasurements(partialRows, partialRows.areas[0], size).filter((item) => item.kind === 'area-gap')
      .length,
    2,
  );
  const blocker = { id: 'blocker', xCm: 0, yCm: 100, widthCm: 100, lengthCm: 50 };
  const distant = { ...structuredClone(second), widthCm: 100, yCm: 150 };
  const blockedRows = patternPlan(first, distant);
  assert.equal(
    model
      .getEditorAreaMeasurements(blockedRows, blockedRows.areas[0], size, [first, blocker, distant])
      .some((item) => item.kind === 'area-gap'),
    false,
  );
  const corner = { ...structuredClone(second), xCm: 100, yCm: 100 };
  const cornerRows = patternPlan(first, corner);
  assert.equal(
    model.getEditorAreaMeasurements(cornerRows, cornerRows.areas[0], size).some((item) => item.kind === 'area-gap'),
    false,
  );
});

test('garden area outlines merge shared and partial edges and retain the bed exterior outline', () => {
  const first = patternArea('single', { widthCm: 100, lengthCm: 200 });
  const second = patternArea('single', { id: 'second', xCm: 100, widthCm: 100, lengthCm: 100 });
  const third = { ...structuredClone(second), id: 'third', yCm: 100 };
  const current = { ...bed, widthCm: 200, lengthCm: 200, areaPlan: patternPlan(first, second, third) };
  assert.deepEqual(model.bedAreaBoundaries(current), [
    [100, 0, 100, 200],
    [100, 100, 200, 100],
  ]);
  assert.deepEqual(model.bedAreaBoundaries({ ...current, areaPlan: patternPlan({ ...first, widthCm: 200 }) }), []);
  const moved = { ...second, xCm: 110, widthCm: 90 };
  assert.ok(
    model
      .bedAreaBoundaries({ ...current, areaPlan: patternPlan(first, moved) })
      .some((segment) => segment.join(',') === '110,0,110,100'),
  );
  assert.deepEqual(current.areaPlan, patternPlan(first, second, third));
});

test('a tight gap between two crops of an alternating pattern warns on both row guides', () => {
  const area = patternArea('alternating', { widthCm: 40 });
  const result = model.previewPlanting(patternPlan(area), bed);
  assert.equal(result.error, null);
  assert.ok(result.patterns.warnings.some((warning) => warning.kind === 'row-spacing'));
  assert.deepEqual(
    result.rowGuides.map((guide) => guide.warning),
    [true, true],
  );
});
