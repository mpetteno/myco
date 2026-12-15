/*
 * The stand-in for historyRepository in the UI tests: the records are the fixture's
 * `historyEvents`; `historyLoad` and `suggestionHistoryLoad` answer instead when a test needs
 * to hold a read or fail it, and `suggestionReads` counts the reads of advice history.
 */

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type * as Real from '@/features/actual-state/api/historyRepository';
import { storageError } from '@/shared/errors/gardenErrors';

import { clone, fixture, standsInFor } from './fixture';

export const loadSuggestionHistory: typeof Real.loadSuggestionHistory = async () => {
  const data = fixture();
  data.suggestionReads = (data.suggestionReads ?? 0) + 1;
  if (data.suggestionHistoryLoad) return (await data.suggestionHistoryLoad()) as GardenEventSnapshot[];
  return clone(data.historyEvents ?? []);
};

export const loadGardenEvent: typeof Real.loadGardenEvent = async (_gardenId, id) => {
  const data = fixture();
  if (data.historyLoad) return (await data.historyLoad(id)) as GardenEventSnapshot;
  const event = data.historyEvents?.find((item) => item.id === id);
  if (!event) throw storageError('history.accessRemoved');
  return clone(event);
};

export const parseHistorySnapshot: typeof Real.parseHistorySnapshot = () => {
  throw new Error('The stand-in reads no database rows');
};

standsInFor<typeof Real>({ loadSuggestionHistory, loadGardenEvent, parseHistorySnapshot });
