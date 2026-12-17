/* The record a correction starts from. See docs/history.md, "Correct and delete history". */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenEventDetails, GardenEventSnapshot, RecordKind } from '@/domain/records/gardenHistory';

export type HistoryDraft = {
  event?: GardenEventSnapshot;
  document: GardenDocument;
  details: GardenEventDetails;
  kind: RecordKind;
  bedId?: string;
};
