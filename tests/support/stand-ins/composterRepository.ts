/*
 * The stand-in for composterRepository in the UI tests: a composter change adds a record to the
 * fixture's `records`, refused as the database refuses it when the record on screen is no
 * longer the latest, or when no composter changed; fill levels live in `fillReadings`, read a page at a time (`fillPageSize`)
 * as the database pages them, behind the gate `fillLoad`.
 */

import type { Composter, ComposterDetails } from '@/domain/layout/composter';
import type { ComposterChange } from '@/domain/records/composterChange';
import { fillLoadTexts, fillSaveTexts } from '@/features/composters/api/composterErrors';
import type * as Real from '@/features/composters/api/composterRepository';
import { recordTexts } from '@/features/records/api/recordErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';
import { addRecord, recordedLayout } from './recordingRepository';

// A failure as the real repository throws it.
const recordFailure = wordedBy(recordTexts);

export const saveComposters: typeof Real.saveComposters = async (
  { gardenId, layout },
  id,
  { date, title, notes },
  composters,
) => {
  const data = fixture();
  await passGate(data.composterSave, recordFailure);
  const existing = data.records?.find((record) => record.id === id);
  if (existing) return clone(existing);
  const latest = recordedLayout(gardenId, date);
  if (latest?.id !== layout?.id || latest?.version !== layout?.version)
    throw recordFailure(refusal(errorCodes.rowChanged));
  const garden = data.currentGarden;
  const scene = latest?.scene ?? { name: garden?.name ?? '', dimensions: garden!.dimensions, beds: [] };
  const withoutPosition = (composters: readonly { id: string; xCm: number; yCm: number }[]) =>
    composters.map(({ xCm: _x, yCm: _y, ...composter }) => composter).sort((a, b) => a.id.localeCompare(b.id));
  const layoutOnly =
    JSON.stringify(withoutPosition(scene.composters ?? [])) === JSON.stringify(withoutPosition(composters));
  // The database takes one changed composter at a time, and nothing else.
  const composterChange = changeBetween(scene.composters ?? [], composters);
  if (!composterChange) throw recordFailure(refusal('22023'));
  const saved = addRecord({
    id,
    gardenId,
    date,
    title,
    notes,
    layoutOnly,
    kind: 'layout',
    status: 'completed',
    order: (data.records?.length ?? 0) + 1,
    version: 1,
    sourceVersion: 1,
    recordedAt: date,
    actorId: null,
    scene: clone({ ...scene, composters }),
    composterChange,
  });
  answer('saveComposter', recordFailure);
  return saved;
};

/** The one change between two lists, as the database works it out. */
export function changeBetween(before: readonly Composter[], after: readonly Composter[]): ComposterChange | undefined {
  const added = after.find(({ id }) => !before.some((item) => item.id === id));
  if (added) return { kind: 'added', composter: detailsOf(added) };
  const removed = before.find(({ id }) => !after.some((item) => item.id === id));
  if (removed) return { kind: 'removed', composter: detailsOf(removed) };
  for (const composter of after) {
    const previous = before.find(({ id }) => id === composter.id);
    if (!previous || JSON.stringify(previous) === JSON.stringify(composter)) continue;
    const details = { composter: detailsOf(composter), previous: detailsOf(previous) };
    return JSON.stringify(details.composter) === JSON.stringify(details.previous)
      ? { kind: 'moved', composter: details.composter }
      : { kind: 'edited', ...details };
  }
  return undefined;
}

const detailsOf = ({ id: _id, xCm: _x, yCm: _y, ...details }: Composter): ComposterDetails => details;

/**
 * A page of readings, newest first, as the database pages them: `fillPageSize` at a time (20
 * unless the fixture says), each before the order of the last reading shown.
 */
export const loadComposterReadings: typeof Real.loadComposterReadings = async (gardenId, composterId, day, before) => {
  const data = fixture();
  data.fillReads = (data.fillReads ?? 0) + 1;
  await passGate(data.fillLoad, wordedBy(fillLoadTexts));
  const size = data.fillPageSize ?? 20;
  const readings = (data.fillReadings ?? [])
    .filter(
      (item) => item.gardenId === gardenId && item.composterId === composterId && item.recordedAt.slice(0, 10) <= day,
    )
    .filter((item) => before === undefined || item.order < before)
    .sort((a, b) => b.order - a.order);
  return { readings: clone(readings.slice(0, size)), hasMore: readings.length > size };
};

export const recordComposterReading: typeof Real.recordComposterReading = async (
  { gardenId, composterId, layout },
  { expected, requestId, percent },
) => {
  const data = fixture();
  await passGate(data.fillSave, wordedBy(fillSaveTexts));
  logTo('fillWrites', { gardenId, composterId, layout, expected, requestId, percent });
  // The database replays a request it knows before it checks the latest reading.
  const replayed = data.fillReadings?.find((item) => item.id === requestId);
  if (replayed) return clone(replayed);
  const latest = data.fillReadings?.find((item) => item.gardenId === gardenId && item.composterId === composterId);
  if ((latest?.id ?? null) !== expected) throw wordedBy(fillSaveTexts)(refusal('40001'));
  const reading = {
    id: requestId,
    gardenId,
    composterId,
    percent,
    recordedAt: new Date().toISOString(),
    order: (data.fillReadings?.length ?? 0) + 1,
  };
  data.fillReadings = [reading, ...(data.fillReadings ?? [])];
  answer('saveFillReading', wordedBy(fillSaveTexts));
  return clone(reading);
};

standsInFor<typeof Real>({ saveComposters, loadComposterReadings, recordComposterReading });
