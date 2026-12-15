/*
 * The stand-in for composterRepository in the UI tests: a composter change adds a record to the
 * fixture's `historyEvents`, refused as the database refuses it when the record on screen is no
 * longer the latest; fill levels live in `fillReadings`.
 */

import { historyError } from '@/features/actual-state/api/historyErrors';
import type * as Real from '@/features/composters/api/composterRepository';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';
import { addRecord, recordedLayout } from './timelineRepository';

export const saveActualComposters: typeof Real.saveActualComposters = async (
  { gardenId, layout },
  id,
  { date, title, notes },
  composters,
) => {
  const data = fixture();
  await passGate(data.composterSave, historyError);
  const existing = data.historyEvents?.find((event) => event.id === id);
  if (existing) return clone(existing);
  const latest = recordedLayout(gardenId, date);
  if (latest?.id !== layout?.id || latest?.eventVersion !== layout?.version)
    throw historyError(refusal(errorCodes.rowChanged));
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

export const endOfInspectionDay: typeof Real.endOfInspectionDay = () => {
  throw new Error('endOfInspectionDay is not part of the stand-in');
};

export const loadFillReadings: typeof Real.loadFillReadings = async (gardenId, binId, day) => {
  const readings = (fixture().fillReadings ?? []).filter(
    (item) => item.gardenId === gardenId && item.binId === binId && item.recordedAt.slice(0, 10) <= day,
  );
  return { readings: clone(readings), hasMore: false };
};

export const recordFillReading: typeof Real.recordFillReading = async (
  { gardenId, binId, layout },
  { expected, requestId, percent },
) => {
  const data = fixture();
  await passGate(data.fillSave, (problem) => problem);
  logTo('fillWrites', { gardenId, binId, layout, expected, requestId, percent });
  const reading = {
    id: requestId,
    gardenId,
    binId,
    percent,
    recordedAt: new Date().toISOString(),
    order: (data.fillReadings?.length ?? 0) + 1,
  };
  data.fillReadings = [reading, ...(data.fillReadings ?? [])];
  return clone(reading);
};

standsInFor<typeof Real>({ saveActualComposters, endOfInspectionDay, loadFillReadings, recordFillReading });
