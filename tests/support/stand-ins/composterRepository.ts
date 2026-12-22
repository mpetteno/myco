/*
 * The stand-in for composterRepository in the UI tests: a composter change adds a record to the
 * fixture's `historyEvents`, refused as the database refuses it when the record on screen is no
 * longer the latest; fill levels live in `fillReadings`, read a page at a time (`fillPageSize`)
 * as the database pages them, behind the gate `fillLoad`.
 */

import { fillLoadTexts, fillSaveTexts } from '@/features/composters/api/composterErrors';
import type * as Real from '@/features/composters/api/composterRepository';
import { historyTexts } from '@/features/records/api/historyErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';
import { addRecord, recordedLayout } from './recordingRepository';

// A failure as the real repository throws it.
const historyFailure = wordedBy(historyTexts);

export const saveActualComposters: typeof Real.saveActualComposters = async (
  { gardenId, layout },
  id,
  { date, title, notes },
  composters,
) => {
  const data = fixture();
  await passGate(data.composterSave, historyFailure);
  const existing = data.historyEvents?.find((event) => event.id === id);
  if (existing) return clone(existing);
  const latest = recordedLayout(gardenId, date);
  if (latest?.id !== layout?.id || latest?.eventVersion !== layout?.version)
    throw historyFailure(refusal(errorCodes.rowChanged));
  const garden = data.currentGarden;
  const document = latest?.document ?? { name: garden?.name ?? '', dimensions: garden!.dimensions, beds: [] };
  const withoutPosition = (bins: readonly { id: string; xCm: number; yCm: number }[]) =>
    bins.map(({ xCm: _x, yCm: _y, ...bin }) => bin).sort((a, b) => a.id.localeCompare(b.id));
  const layoutOnly =
    JSON.stringify(withoutPosition(document.composters ?? [])) === JSON.stringify(withoutPosition(composters));
  return addRecord({
    id,
    gardenId,
    date,
    title,
    notes,
    layoutOnly,
    kind: 'layout',
    status: 'completed',
    order: (data.historyEvents?.length ?? 0) + 1,
    eventVersion: 1,
    sourceVersion: 1,
    recordedAt: date,
    actorId: null,
    document: clone({ ...document, composters }),
  });
};

/**
 * A page of readings, newest first, as the database pages them: `fillPageSize` at a time (20
 * unless the fixture says), each before the order of the last reading shown.
 */
export const loadFillReadings: typeof Real.loadFillReadings = async (gardenId, binId, day, before) => {
  const data = fixture();
  data.fillReads = (data.fillReads ?? 0) + 1;
  await passGate(data.fillLoad, wordedBy(fillLoadTexts));
  const size = data.fillPageSize ?? 20;
  const readings = (data.fillReadings ?? [])
    .filter((item) => item.gardenId === gardenId && item.binId === binId && item.recordedAt.slice(0, 10) <= day)
    .filter((item) => before === undefined || item.order < before)
    .sort((a, b) => b.order - a.order);
  return { readings: clone(readings.slice(0, size)), hasMore: readings.length > size };
};

export const recordFillReading: typeof Real.recordFillReading = async (
  { gardenId, binId, layout },
  { expected, requestId, percent },
) => {
  const data = fixture();
  await passGate(data.fillSave, wordedBy(fillSaveTexts));
  logTo('fillWrites', { gardenId, binId, layout, expected, requestId, percent });
  // The database replays a request it knows before it checks the latest reading.
  const replayed = data.fillReadings?.find((item) => item.id === requestId);
  if (replayed) return clone(replayed);
  const latest = data.fillReadings?.find((item) => item.gardenId === gardenId && item.binId === binId);
  if ((latest?.id ?? null) !== expected) throw wordedBy(fillSaveTexts)(refusal('40001'));
  const reading = {
    id: requestId,
    gardenId,
    binId,
    percent,
    recordedAt: new Date().toISOString(),
    order: (data.fillReadings?.length ?? 0) + 1,
  };
  data.fillReadings = [reading, ...(data.fillReadings ?? [])];
  answer('saveFillReading', wordedBy(fillSaveTexts));
  return clone(reading);
};

standsInFor<typeof Real>({ saveActualComposters, loadFillReadings, recordFillReading });
