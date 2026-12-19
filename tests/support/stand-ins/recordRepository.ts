/*
 * The stand-in for recordRepository in the UI tests: the records are the fixture's
 * `historyEvents`; `historyLoad` and `suggestionHistoryLoad` answer instead when a test needs
 * to hold a read or fail it; `suggestionReads` counts the reads of advice history and
 * `recordReads` the reads of one record.
 */

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { historyTexts } from '@/features/records/api/historyErrors';
import type * as Real from '@/features/records/api/recordRepository';
import { dataErrorOfKind } from '@/shared/errors/dataError';

import { clone, fixture, standsInFor } from './fixture';

export const loadRecords: typeof Real.loadRecords = async () => {
  const data = fixture();
  data.suggestionReads = (data.suggestionReads ?? 0) + 1;
  if (data.suggestionHistoryLoad) return (await data.suggestionHistoryLoad()) as GardenEventSnapshot[];
  return clone(data.historyEvents ?? []);
};

export const loadRecord: typeof Real.loadRecord = async (_gardenId, id) => {
  const data = fixture();
  data.recordReads = (data.recordReads ?? 0) + 1;
  if (data.historyLoad) return (await data.historyLoad(id)) as GardenEventSnapshot;
  const event = data.historyEvents?.find((item) => item.id === id);
  if (!event) throw dataErrorOfKind('gone', historyTexts);
  return clone(event);
};

export const recordWithSceneFromRow: typeof Real.recordWithSceneFromRow = () => {
  throw new Error('The stand-in reads no database rows');
};

export const recordFromRow: typeof Real.recordFromRow = () => {
  throw new Error('The stand-in reads no database rows');
};

standsInFor<typeof Real>({ loadRecords, loadRecord, recordFromRow, recordWithSceneFromRow });
