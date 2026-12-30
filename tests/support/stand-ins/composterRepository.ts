/*
 * The stand-in for composterRepository in the UI tests: fill levels live in `fillReadings`, read a
 * page at a time (`fillPageSize`) as the database pages them, behind the gate `fillLoad`.
 */

import { fillLoadTexts, fillSaveTexts } from '@/features/composters/api/composterErrors';
import type * as Real from '@/features/composters/api/composterRepository';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';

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

standsInFor<typeof Real>({ loadComposterReadings, recordComposterReading });
