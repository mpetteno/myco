import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan, component, bed } from '../../support/fixtures/patterns.mjs';
import { loadModule, cleanupModules } from '../../support/loader.mjs';
const model = await loadModule('tests/support/modules/patterns.ts', 'pattern-geometry');
after(cleanupModules);

// The one area of a plan holding only it, as a preview shows it, with the plan's error.
const NO_AREA = { regions: [], warnings: [], rowGuides: [], plants: 0, rows: 0, components: [] };

const preview = (area, size = area) => {
  const shown = model.previewPlan(patternPlan(area), size);
  return { ...(shown.areas.get(area.id) ?? NO_AREA), points: shown.points, error: shown.error };
};

// The measurements of one row area of a plan, and the editor's, as the canvas asks for them.
const measured = (plan, area, size) => model.areaMeasurements(area, model.previewPlan(plan, size));

const editorGaps = (plan, area, size, obstacles = model.rowAreas(plan)) =>
  model.rowAreaGapGuides(area, model.previewPlan(plan, size), obstacles);

// Each entry's colour index, as a screen reads it: its crop's among the colours of the pattern's crops.
function entryColors(pattern, scope) {
  const components = model.patternComponents(pattern),
    colors = model.createCropColorMap(model.cropColorKeys(components.map((entry) => entry.crop)), scope);
  return new Map(components.map((entry) => [entry.id, colors.get(model.cropColorKey(entry.crop))]));
}

test('confirmed positions retain their coordinates and only occupied rows count in recorded summaries', () => {
  for (const kind of ['single', 'alternating', 'in-row']) {
    const area = patternArea(kind);
    const full = preview(area);
    const selected = [full.points[0], full.points[2]];
    const partial = preview({ ...area, occupiedPlantPositions: selected.map((point) => point.positionId) });
    assert.deepEqual(partial.points, selected);
    assert.equal(partial.plants, 2);
    assert.equal(partial.rows, 1);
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

test('the places left out of an area with some plants are empty places; an area with none, or whole, has no empty place', () => {
  for (const kind of ['single', 'alternating', 'in-row']) {
    const area = patternArea(kind);
    const full = preview(area);
    const [first, ...others] = full.points;
    const partial = preview({ ...area, occupiedPlantPositions: [first.positionId] });
    assert.deepEqual(partial.emptyPlaces, others);
    assert.deepEqual(full.emptyPlaces, []);
    assert.deepEqual(preview({ ...area, occupiedPlantPositions: [] }).emptyPlaces, []);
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
        result.components.map((c) => c.plants),
        expected,
      );
      assert.equal(
        result.points.length,
        expected.reduce((a, b) => a + b),
      );
      assert.ok(result.points.every((point) => point.xCm % 5 === 0 && point.yCm % 5 === 0));
      // Three rows are A, B, A at 15, 50 and 85 cm: the two rows of A are 70 cm apart, and B has one row.
      assert.deepEqual(
        result.warnings.filter((w) => w.kind === 'row-spacing'),
        [],
      );
    }
});

test('alternating rows measure the row gap between rows of the same crop, against that crop', () => {
  const wide = component('b', { crop: { ...component('b').crop, rowSpacingCm: 50 } });
  // Rows A, B, A, B at 15, 40, 60 and 85 cm: each crop's rows are 45 cm apart, enough for A (40) and not for B (50).
  const area = patternArea('alternating', {
    rowCount: 4,
    pattern: { kind: 'alternating', components: [component('a', { plantSpacingCm: 30 }), wide] },
  });
  const shown = model.previewPlan(patternPlan(area), bed);
  assert.deepEqual(
    shown.areas.get(area.id).warnings.filter((w) => w.kind === 'row-spacing'),
    [
      {
        areaId: area.id,
        rowIndex: 1,
        toRowIndex: 3,
        componentIds: ['b'],
        kind: 'row-spacing',
        actualCm: 45,
        recommendedCm: 50,
      },
    ],
  );
  assert.deepEqual(
    shown.rowGuides.map((guide) => guide.warning),
    [false, true, false, true],
  );
  const gaps = model.areaMeasurements(area, shown).filter((item) => item.kind === 'row-gap');
  assert.deepEqual(
    gaps.map(({ id, distanceCm, recommendedCm, warning }) => [id, distanceCm, recommendedCm, warning]),
    [
      ['row-gap-2', 45, 40, false],
      ['row-gap-3', 45, 50, true],
    ],
  );
  assert.deepEqual(
    gaps.map(({ start, end }) => [start.xCm, end.xCm]),
    [
      [15, 60],
      [40, 85],
    ],
  );
  assert.notEqual(gaps[0].start.yCm, gaps[1].start.yCm, 'each crop has a line of its own');
});

test('rows of one crop in a row, or of two cultivars of it, are measured to each other', () => {
  const gapsOf = (components, rowCount) => {
    const area = patternArea('alternating', { rowCount, pattern: { kind: 'alternating', components } });
    return model
      .areaMeasurements(area, model.previewPlan(patternPlan(area), bed))
      .filter((item) => item.kind === 'row-gap')
      .map(({ id, start, end }) => [id, start.xCm, end.xCm]);
  };
  const a = component('a'),
    secondA = { ...structuredClone(a), id: 'second-a' },
    b = component('b');
  // Rows A, A, B, A, A: the B row between two A rows is stepped over, and has no gap of its own.
  const [first, over, last] = gapsOf([a, secondA, b], 5);
  assert.deepEqual([first[0], over[0], last[0]], ['row-gap-1', 'row-gap-3', 'row-gap-4']);
  assert.deepEqual([first[1], over[1], last[1], last[2]], [15, first[2], over[2], 85]);
  const cultivar = {
    ...b,
    crop: { ...a.crop, cultivarId: 'cultivar-b', cultivarName: 'Cultivar B', cultivarVersion: 1 },
  };
  assert.deepEqual(
    gapsOf([a, cultivar], 2).map(([id]) => id),
    ['row-gap-1'],
    'two cultivars of a crop are that crop',
  );
  assert.deepEqual(gapsOf([a, b], 2), [], 'two rows of two crops have no row of their own crop to be measured to');
});

test('repeated crops retain entry identity, partial sequence cycles and per-component counts', () => {
  const a = component('a'),
    secondA = { ...structuredClone(a), id: 'second-a' },
    b = component('b');
  const result = preview(
    patternArea('alternating', {
      rowCount: 5,
      widthCm: 200,
      pattern: { kind: 'alternating', components: [a, secondA, b] },
    }),
  );
  assert.equal(result.error, null);
  assert.deepEqual(
    result.components.map((e) => e.plants),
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

// Two crops along each row, set 25 cm apart, the first of a crop that asks for 60 cm.
const tightInRow = () => {
  const area = patternArea('in-row');
  area.pattern.components[0].plantSpacingCm = 25;
  area.pattern.components[1].plantSpacingCm = 25;
  area.pattern.components[0].crop.plantSpacingCm = 60;
  return area;
};

test('crops set closer along a row than one of them asks are drawn with a warning', () => {
  const result = preview(tightInRow());
  assert.equal(result.error, null);
  assert.ok(result.warnings.some((w) => w.kind === 'transition-spacing'));
});

test('the crops of a row follow each other in order, sharing what is left over of its length', () => {
  const [first, second] = preview(tightInRow()).points.filter((p) => p.rowIndex === 0);
  assert.deepEqual([first.componentId, second.componentId], ['a', 'b']);
  assert.equal(first.yCm, 15);
  assert.equal(second.yCm - first.yCm, 30, '25 cm and its share of what is left over');
});

test('a crop that names no plant spacing brings no warning on the gap to its neighbour', () => {
  const area = tightInRow();
  area.pattern.components[1].crop.plantSpacingCm = null;
  assert.equal(preview(area).warnings.filter((w) => w.kind === 'transition-spacing').length, 0);
});

test('the plants of mixed rows stand at the border distance chosen, else at the widest of their crops', () => {
  const area = tightInRow();
  area.pattern.components[1].crop.plantSpacingCm = null;
  area.pattern.components[1].crop.borderDistanceCm = 30;
  area.clearancesCm = { left: 20 };
  const bordered = preview(area);
  assert.equal(bordered.error, null);
  assert.equal(Math.min(...bordered.points.map((p) => p.xCm)), 20, 'the chosen distance, below the 30 cm of a crop');
  assert.equal(Math.min(...bordered.points.map((p) => p.yCm)), 30, 'the widest of the crops where none is chosen');
});

test('malformed patterns, impossible fits and aggregate candidate limits fail without partial geometry', () => {
  for (const modify of [
    (a) => (a.pattern = null),
    (a) => (a.pattern.components[1].id = 'a'),
    (a) => (a.pattern.components[1].crop.id = 'crop-a'),
    (a) => (a.pattern.components[0].crop.typeVersion = 0),
    (a) => (a.pattern.components[0].crop.cultivarId = 'missing-fields'),
    (a) => (a.pattern.components[0].plantSpacingCm = 0),
    (a) => (a.pattern.components[0].extra = 1),
    (a) => (a.rowCount = 1),
    (a) => (a.rowCount = undefined),
    (a) => (a.rowSpacingCm = NaN),
    (a) => (a.clearancesCm = { left: -5 }),
    (a) => (a.widthCm = 25),
  ]) {
    const area = patternArea();
    modify(area);
    const result = preview(area);
    assert.ok(result.error, JSON.stringify(area));
    assert.deepEqual(result.points, []);
  }
  const huge = patternArea('alternating', { widthCm: 100000, lengthCm: 100000, rowCount: null, rowSpacingCm: 5 });
  assert.deepEqual(preview(huge).error, { key: 'planting.validation.tooManyPlants' });
});

test('copying creates fresh IDs and the preview draws the pattern geometry', () => {
  const plan = patternPlan(patternArea('alternating')),
    original = structuredClone(plan),
    copy = model.copyAreaPlan(plan);
  assert.notEqual(copy.areas[0].id, plan.areas[0].id);
  assert.notEqual(copy.areas[0].pattern.components[0].id, plan.areas[0].pattern.components[0].id);
  assert.deepEqual(plan, original);
  assert.equal(model.validateAreaPlan(copy, bed), null);
  assert.deepEqual(model.areaPlanFromBed({ ...bed, areaPlan: plan }), plan);
  const shown = model.previewPlan(plan, bed);
  assert.equal(shown.error, null);
  assert.deepEqual(
    shown.points.map(({ xCm, yCm, positionId }) => ({ xCm, yCm, positionId })),
    model.previewPlan(copy, bed).points.map(({ xCm, yCm, positionId }) => ({ xCm, yCm, positionId })),
  );
});

test('an invalid mulch layer in another area still leaves the row crop in ground history', () => {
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
    [{ id: 'record', date: '2026-11-24', order: 1, scene: garden }],
    '2026-11-24',
  );
  assert.deepEqual(
    observations.map((observation) => observation.crop.id),
    [rows.pattern.crop.id],
  );
});

// A bed whose one area alternates rows of two crops, in a garden of its own.
const alternatingBed = () => {
  const plan = patternPlan(patternArea('alternating'));
  const current = { ...bed, areaPlan: plan };
  return { plan, current, garden: { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [current] } };
};

test('the totals of a garden count the plants of each crop of a mixed area', () => {
  const recap = model.gardenTotals([alternatingBed().current]);
  assert.equal(recap.totalPlants, 15);
  assert.deepEqual(
    recap.crops.map((crop) => crop.plants),
    [9, 6],
  );
});

test('the planting work of a mixed area gives each crop its plants and its rows', () => {
  const work = model.generateActivityWork(alternatingBed().garden, { bedId: bed.id, activity: 'planting' });
  assert.ok(
    work.workItems.some(
      (item) => item.text.includes('9 Crop a plants') && item.text.includes('Rows of crop A in the pattern'),
    ),
  );
  assert.ok(
    work.workItems.some(
      (item) => item.text.includes('6 Crop b plants') && item.text.includes('Rows of crop B in the pattern'),
    ),
  );
});

test('the ground history of a mixed area gives each crop its share of the ground', () => {
  const observations = model.groundHistory(
    [{ id: 'record', date: '2026-11-24', order: 1, scene: alternatingBed().garden }],
    '2026-11-24',
  );
  assert.equal(observations.length, 2);
  assert.deepEqual(
    observations.map((o) => o.widthCm * o.lengthCm),
    [10000, 10000],
  );
});

test('the two crops of a mixed area are judged as companions once', () => {
  const rule = {
    id: 'rule',
    version: 1,
    first: { kind: 'crop', id: 'crop-a' },
    second: { kind: 'crop', id: 'crop-b' },
    relationship: 'caution',
    notes: 'Fixture caution',
  };
  const advice = model.bedCompanions(alternatingBed().plan, { crops: [], families: [], rules: [rule] }).pairs;
  assert.equal(advice.length, 1);
  assert.equal(advice[0].relationship, 'caution');
  assert.deepEqual(
    advice[0].crops.map((crop) => crop.id),
    ['crop-a', 'crop-b'],
  );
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
          pattern: { kind: 'in-row', sequence, components: [component('a'), component('b'), component('c')] },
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
        for (const count of result.components)
          assert.equal(count.plants, result.points.filter((point) => point.componentId === count.componentId).length);
      }
    }
});

test('within-row spacing uses the largest chosen grid gap, complete first cycles, strict schemas and bounded geometry', () => {
  const area = patternArea('in-row', { rowCount: 1 });
  area.pattern.components[0].plantSpacingCm = 31.1;
  const result = preview(area);
  assert.equal(result.error, null);
  assert.deepEqual(
    result.points.map((point) => point.yCm),
    [15, 60, 100, 145, 185],
    'at least 35 cm apart, from border to border',
  );
  const short = { ...area, lengthCm: 60 };
  assert.ok(preview(short).error);
  for (const mutation of [
    (a) => delete a.pattern.sequence,
    (a) => (a.pattern.sequence = 'unknown'),
    (a) => (a.pattern.sequence = ['repeat']),
    (a) => (a.pattern.extra = true),
    (a) => (a.pattern.components[0].extra = 1),
  ]) {
    const invalid = structuredClone(area);
    mutation(invalid);
    assert.ok(preview(invalid).error);
  }
  const large = patternArea('in-row', { widthCm: 100000, lengthCm: 100000, rowCount: null, rowSpacingCm: 5 });
  large.pattern.components.forEach((entry) => (entry.plantSpacingCm = 5));
  assert.deepEqual(preview(large).points, []);
  assert.deepEqual(preview(large).error, { key: 'planting.validation.tooManyPlants' });
});

// An in-row area of each arrangement, alone in the plan of a bed, which what is done with it leaves as it was.
function eachArrangement(check) {
  for (const sequence of model.IN_ROW_SEQUENCES) {
    const area = patternArea('in-row', { lengthCm: 300 });
    area.pattern.sequence = sequence;
    const plan = patternPlan(area),
      size = { ...bed, widthCm: 200, lengthCm: 300 },
      original = structuredClone(plan);
    check({ sequence, area, plan, size });
    assert.deepEqual(plan, original);
  }
}

test('a copy of an in-row area keeps its arrangement and its crops, each entry under a new id', () => {
  eachArrangement(({ sequence, area, plan, size }) => {
    const pasted = model.pastedArea(area, size, plan);
    assert.ok(pasted);
    assert.equal(pasted.pattern.sequence, sequence);
    assert.deepEqual(
      pasted.pattern.components.map((entry) => entry.crop),
      area.pattern.components.map((entry) => entry.crop),
    );
    assert.ok(pasted.pattern.components.every((entry) => !area.pattern.components.some((old) => old.id === entry.id)));
  });
});

test('an in-row area made wider keeps its pattern', () => {
  eachArrangement(({ area, plan, size }) => {
    const resized = model.resizePlanAreas(plan, { ...area, widthCm: 150 }, size);
    assert.ok(resized);
    assert.deepEqual(resized[0].pattern, area.pattern);
  });
});

test('an in-row area made too short for its pattern is refused', () => {
  eachArrangement(({ area, plan, size }) => {
    assert.equal(model.resizePlanAreas(plan, { ...area, lengthCm: 50 }, size), null);
  });
});

test('both parts of a split in-row area keep its arrangement', () => {
  eachArrangement(({ sequence, area, plan, size }) => {
    const split = model.splitPlanArea(plan, area.id, size);
    assert.equal(split.error, undefined);
    assert.equal(split.plan.areas.length, 2);
    assert.ok(split.plan.areas.every((part) => part.pattern.sequence === sequence));
  });
});

test('a bed made larger and then as it was keeps the pattern and the plan of its in-row area', () => {
  eachArrangement(({ area, plan, size }) => {
    const grown = model.resizeBedContents({ ...size, areaPlan: plan }, { ...size, widthCm: 300, lengthCm: 450 });
    assert.equal(grown.error, null);
    assert.deepEqual(grown.bed.areaPlan.areas[0].pattern, area.pattern);
    const shrunk = model.resizeBedContents(grown.bed, size);
    assert.equal(shrunk.error, null);
    assert.deepEqual(shrunk.bed.areaPlan, plan);
  });
});

test('the gap between the crops of a row is measured in every arrangement', () => {
  eachArrangement(({ plan, size }) => {
    const measurements = measured(plan, plan.areas[0], size);
    assert.ok(measurements.some((item) => item.id === 'sequence-gap-1' && item.distanceCm === 30));
  });
});

// The garden of one bed that holds the plan.
const gardenOf = (plan, size) => ({
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...size, areaPlan: plan }],
});

test('the planting work of an in-row area names its arrangement', () => {
  eachArrangement(({ sequence, plan, size }) => {
    assert.ok(
      model
        .generateActivityWork(gardenOf(plan, size), { bedId: bed.id, activity: 'planting' })
        .workItems.some((item) => item.text.includes(`Crop B of each row, ${sequence}`)),
    );
  });
});

test('the ground history of an in-row area covers its ground once in every arrangement', () => {
  eachArrangement(({ area, plan, size }) => {
    const observations = model.groundHistory(
      [{ id: 'record', date: '2026-11-24', order: 1, scene: gardenOf(plan, size) }],
      '2026-11-24',
    );
    assert.equal(
      observations.reduce((sum, o) => sum + o.widthCm * o.lengthCm, 0),
      area.widthCm * area.lengthCm,
    );
  });
});

test('mixed crop colors distinguish all eight selections, including cultivars, and survive reorder, copies and reloads', () => {
  const components = Array.from({ length: 8 }, (_, i) => component(`entry-${i}`, { plantSpacingCm: 10 }));
  components[1].crop = { ...components[0].crop, cultivarId: 'variety', cultivarName: 'Variety', cultivarVersion: 1 };
  for (const kind of ['alternating', 'in-row']) {
    const area = patternArea(kind, { widthCm: 500, lengthCm: 1000, rowCount: 8 });
    area.pattern.components = components.map((entry) => structuredClone(entry));
    const plan = patternPlan(area),
      colors = entryColors(area.pattern);
    for (const dark of [false, true])
      assert.equal(new Set([...colors.values()].map((index) => model.cropColorAt(index, dark))).size, 8);
    const shown = model.previewPlan(plan, area);
    const cropColors = model.createCropColorMap(
      model.cropColorKeys(area.pattern.components.map((entry) => entry.crop)),
    );
    const indexOf = (crop) => cropColors.get(model.cropColorKey(crop));
    assert.equal(shown.error, null);
    assert.ok(shown.points.every((point) => indexOf(point.crop) === colors.get(point.componentId)));
    assert.ok(shown.rowGuides.every((guide) => indexOf(guide.crop) === colors.get(guide.componentId)));
    const reversed = { ...area.pattern, components: [...area.pattern.components].reverse() };
    assert.deepEqual(entryColors(reversed), colors, 'reordering components keeps their colors');
    const copied = model.copyAreaPlan(plan).areas[0].pattern;
    assert.deepEqual(
      copied.components.map((entry) => entryColors(copied).get(entry.id)),
      area.pattern.components.map((entry) => colors.get(entry.id)),
    );
    assert.deepEqual(entryColors(JSON.parse(JSON.stringify(area.pattern))), colors);
    const repeated = {
      ...area.pattern,
      components: [
        area.pattern.components[0],
        { ...area.pattern.components[0], id: 'repeat' },
        area.pattern.components[1],
      ],
    };
    const repeatedColors = entryColors(repeated);
    assert.equal(repeatedColors.get('repeat'), repeatedColors.get(area.pattern.components[0].id));
    assert.notEqual(repeatedColors.get('repeat'), repeatedColors.get(area.pattern.components[1].id));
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
          components: Array.from({ length: 8 }, (_, crop) => component(`crop-${index * 8 + crop}`)),
        },
      }),
    ),
  }));
  const identities = model.gardenCropIdentities(beds),
    colors = model.createCropColorMap(model.cropColorKeys(identities));
  assert.equal(colors.size, 24);
  for (const dark of [false, true])
    assert.equal(new Set([...colors.values()].map((index) => model.cropColorAt(index, dark))).size, 24);
  for (const current of beds) {
    const shown = model.previewPlan(current.areaPlan, { ...current, lengthCm: 1000 });
    // Individual components use the same global assignment, even in another pattern.
    for (const entry of current.areaPlan.areas[0].pattern.components) {
      const single = { kind: 'single', crop: entry.crop, plantSpacingCm: entry.plantSpacingCm };
      assert.equal(entryColors(single, colors).get('single'), colors.get(model.cropColorKey(entry.crop)));
    }
    assert.equal(shown.error, null);
    assert.ok(shown.points.every((point) => colors.has(model.cropColorKey(point.crop))));
  }
  const first = identities[0],
    cultivar = { ...first, cultivarId: 'special' };
  const extended = model.createCropColorMap(model.cropColorKeys([first, cultivar, component('new').crop]), colors);
  for (const [key, index] of colors)
    assert.equal(extended.get(key), index, 'a draft must not recolor the rest of the garden');
  assert.notEqual(extended.get(model.cropColorKey(first)), extended.get(model.cropColorKey(cultivar)));
  assert.deepEqual(
    model.createCropColorMap(model.cropColorKeys(model.gardenCropIdentities([...beds].reverse()))),
    colors,
  );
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
      const guide = editorGaps(rows, rows.areas[0], size).find((item) => item.kind === 'area-gap');
      assert.ok(guide);
      assert.equal(guide.distanceCm, 30 + space);
      const reverse = editorGaps(rows, rows.areas[1], size).find((item) => item.kind === 'area-gap');
      assert.equal(reverse.distanceCm, guide.distanceCm);
      const borders = model.measuredClearances(measured(rows, rows.areas[0], size), rows.areas[0]);
      assert.equal(borders[direction === 'length' ? 'right' : 'bottom'], 15);
      assert.equal(
        model
          .visibleAreaMeasurements([
            ...editorGaps(rows, rows.areas[0], size),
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
  first.pattern.components.forEach((entry) => (entry.plantSpacingCm = 35));
  const second = patternArea('single', { id: 'second', yCm: 100, widthCm: 100, lengthCm: 100, rowCount: 1 });
  second.pattern.plantSpacingCm = 50;
  const plan = patternPlan(first, second),
    rows = plan,
    size = { widthCm: 200, lengthCm: 250 };
  assert.equal(editorGaps(rows, rows.areas[0], size).find((item) => item.kind === 'area-gap').distanceCm, 30);
  const third = { ...structuredClone(second), id: 'third', xCm: 50, yCm: 100, widthCm: 50 };
  second.widthCm = 50;
  const partialRows = patternPlan(first, second, third);
  assert.equal(
    editorGaps(partialRows, partialRows.areas[0], size).filter((item) => item.kind === 'area-gap').length,
    2,
  );
  const blocker = { id: 'blocker', xCm: 0, yCm: 100, widthCm: 100, lengthCm: 50 };
  const distant = { ...structuredClone(second), widthCm: 100, yCm: 150 };
  const blockedRows = patternPlan(first, distant);
  assert.equal(
    editorGaps(blockedRows, blockedRows.areas[0], size, [first, blocker, distant]).some(
      (item) => item.kind === 'area-gap',
    ),
    false,
  );
  const corner = { ...structuredClone(second), xCm: 100, yCm: 100 };
  const cornerRows = patternPlan(first, corner);
  assert.equal(
    editorGaps(cornerRows, cornerRows.areas[0], size).some((item) => item.kind === 'area-gap'),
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

test('a tight gap between two rows of a crop of an alternating pattern warns on both, and not on the row between', () => {
  const area = patternArea('alternating', { widthCm: 60, rowCount: 3 });
  const result = model.previewPlan(patternPlan(area), bed);
  assert.equal(result.error, null);
  assert.ok(result.areas.get(area.id).warnings.some((warning) => warning.kind === 'row-spacing'));
  assert.deepEqual(
    result.rowGuides.map((guide) => guide.warning),
    [true, false, true],
  );
});

test('the widest row spacing of a pattern counts only once every entry has a crop that names one', () => {
  const wide = component('b', { crop: { ...component('b').crop, rowSpacingCm: 55 } });
  const pattern = { kind: 'alternating', components: [component('a'), wide] };
  assert.equal(model.widestRowSpacingCm(pattern), 55);
  const unnamed = component('c', { crop: { ...component('c').crop, rowSpacingCm: null } });
  assert.equal(model.widestRowSpacingCm({ ...pattern, components: [component('a'), unnamed] }), 0);
  // A new entry copies the first one's crop details, with no crop of its own.
  const blank = component('d', { crop: { ...component('a').crop, id: '', name: '' }, plantSpacingCm: 0 });
  assert.equal(model.widestRowSpacingCm({ ...pattern, components: [wide, blank] }), 0);
  assert.equal(model.widestRowSpacingCm(patternArea('single').pattern), 40);
});

test('the plant gap of an in-row pattern is its widest entry on the grid, once every entry has one', () => {
  const pattern = patternArea('in-row').pattern;
  assert.equal(model.inRowGapCm(pattern), 30);
  const components = [component('a', { plantSpacingCm: 32 }), component('b', { plantSpacingCm: 12 })];
  assert.equal(model.inRowGapCm({ ...pattern, components }), 35);
  assert.equal(
    model.inRowGapCm({ ...pattern, components: [component('a'), component('b', { plantSpacingCm: 0 })] }),
    null,
  );
});
