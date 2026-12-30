/*
 * Characterises the plan model: how the client validates and previews every
 * plan of the corpus. The results are recorded in plan-corpus.client.json; a
 * change to the plan model must leave them as they are, or explain each
 * difference. Record again with UPDATE_PLAN_CORPUS=1.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { readRecords, recording, writeRecords } from '../../support/plan-corpus/plan-corpus-records.mjs';
import { planCorpus } from '../../support/plan-corpus/plan-corpus.mjs';

const model = await loadModule('tests/support/plan-corpus/plan-corpus-modules.ts', 'plan-corpus');
after(cleanupModules);

// Records the message key and its values, so the wording can change freely.
const messageKey = (key, values) => (values && Object.keys(values).length ? `${key} ${JSON.stringify(values)}` : key);

// A message the model returns, worded by messageKey: the form the records keep.
const worded = (message) => message && model.messageText(messageKey, message);

// The two ways the app looks at a saved plan today. A change to the plan model
// may change these adapters, never the records.
function validate(plan, bed) {
  try {
    return worded(model.validateAreaPlan(plan, bed));
  } catch {
    // Some malformed plans crash the validator instead of being refused; which error is not characterised.
    return 'throws';
  }
}

function look(plan, bed) {
  const shown = model.previewPlan(plan, bed);
  const { preview, point } = recordedShape(plan, shown);
  // A gap between two plants starts and ends at the plants themselves.
  const ends = (measurement) => ({
    ...measurement,
    start: measurement.start.positionId ? point(measurement.start) : measurement.start,
    end: measurement.end.positionId ? point(measurement.end) : measurement.end,
  });
  return {
    preview,
    measurements: () => model.rowAreas(plan).map((area) => model.areaMeasurements(area, shown).map(ends)),
  };
}

// The preview in the shape the records were taken from: flat lists with each area's place among
// the row areas and its crop colours, and the drawing's own result beside them.
function recordedShape(plan, shown) {
  const rows = model.rowAreas(plan);
  const place = new Map(rows.map((area, index) => [area.id, index]));
  const colors = model.createCropColorMap(
    model.cropColorKeys(rows.flatMap((area) => model.patternComponents(area.pattern).map((entry) => entry.crop))),
  );
  const index = (areaId, componentId) => {
    const crop = model
      .patternComponents(rows[place.get(areaId)].pattern)
      .find((entry) => entry.id === componentId)?.crop;
    return crop?.id ? colors.get(model.cropColorKey(crop)) : undefined;
  };
  const areas = [...shown.areas];
  const keys = new Map(
    shown.points.map((point) => [JSON.stringify([point.areaId, point.componentId]), model.cropColorKey(point.crop)]),
  );
  const guide = ({ crop: _crop, warning, ...rest }) => rest;
  // A row gap to the next row was recorded without the row it reaches; one that steps over rows names it.
  const warned = ({ toRowIndex, ...rest }) =>
    toRowIndex === undefined || toRowIndex === rest.rowIndex + 1 ? rest : { ...rest, toRowIndex };
  const point = (item) => ({
    ...item,
    areaIndex: place.get(item.areaId),
    colorKey: model.cropColorKey(item.crop),
    cropColorIndex: index(item.areaId, item.componentId),
  });
  const error = worded(shown.error);
  const preview = {
    error,
    counts: areas.map(([, area]) => ({ plants: area.plants, rows: area.rows, components: area.components })),
    points: shown.points.map(point),
    rowGuides: shown.rowGuides.map((item) => ({
      ...guide(item),
      areaIndex: place.get(item.areaId),
      colorKey: keys.get(JSON.stringify([item.areaId, item.componentId])),
      cropColorIndex: index(item.areaId, item.componentId),
      warning: item.warning,
    })),
    patterns: {
      points: shown.points,
      rowGuides: shown.rowGuides.map(guide),
      regions: areas.flatMap(([, area]) => area.regions),
      warnings: areas.flatMap(([, area]) => area.warnings.map(warned)),
      counts: areas.map(([areaId, area]) => ({
        areaId,
        plants: area.plants,
        rows: area.rows,
        components: area.components,
      })),
      error,
    },
  };
  return { preview, point };
}

// JSON with sorted keys, so the order in which a result is built does not matter.
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`;
  return typeof value === 'number' && !Number.isFinite(value) ? `"${value}"` : JSON.stringify(value);
}

const digest = (value) => createHash('sha256').update(canonical(value)).digest('hex').slice(0, 16);

// [validation, preview error, "plants/rows" per row area, preview digest, measurements digest].
function characterise({ plan, bed }) {
  const validation = validate(plan, bed);
  let seen;
  try {
    seen = look(plan, bed);
  } catch {
    // Only a plan the validator refuses may fail to preview; which error it throws is not characterised.
    return [validation, 'throws'];
  }
  const { preview } = seen;
  const counts = preview.counts.map((count) => `${count.plants}/${count.rows}`).join(' ');
  return [validation, preview.error, counts, digest(preview), preview.error ? null : digest(seen.measurements())];
}

const corpus = planCorpus();
const results = Object.fromEntries(corpus.map((item) => [item.name, characterise(item)]));

test('every plan of the corpus is validated and previewed as recorded', () => {
  if (recording) {
    writeRecords('client', results);
    return;
  }
  const recorded = readRecords('client');
  assert.deepEqual(Object.keys(results), Object.keys(recorded), 'the corpus and its records list the same plans');
  const changed = corpus
    .filter(({ name }) => {
      const [was, now] = [recorded[name], results[name]];
      // A plan that used to crash may now be refused or previewed; anything else must be identical.
      if (was[0] === 'throws') return now[0] === null;
      return was[1] === 'throws' ? was[0] !== now[0] : JSON.stringify(was) !== JSON.stringify(now);
    })
    .map(
      ({ name }) =>
        `${name}\n    recorded ${JSON.stringify(recorded[name])}\n    now      ${JSON.stringify(results[name])}`,
    );
  assert.equal(changed.length, 0, `${changed.length} plans changed:\n  ${changed.join('\n  ')}`);
});

test('a plan the validator accepts previews without an error', () => {
  for (const { name } of corpus) {
    const [validation, error] = results[name];
    if (validation === null) assert.equal(error, null, name);
  }
});
