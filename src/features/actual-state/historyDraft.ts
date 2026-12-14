import type { Ref } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventDetails, GardenEventSnapshot, RecordKind } from '@/domain/records/gardenHistory';

export type HistoryDraft = {
  event?: GardenEventSnapshot;
  document: GardenDocument;
  details: GardenEventDetails;
  basis?: string;
  kind: RecordKind;
  bedId?: string;
};
export type HistoryDraftBridge = {
  beforeLeaving: () => Promise<string | null>;
  getCurrent: () => SavedGarden;
  getEditingBedId?: () => string | null;
  adopt?: (garden: SavedGarden) => void;
};
export type HistoryEditorOptions = {
  bedId?: string;
  bridge: Ref<HistoryDraftBridge>;
  onValidityChange: (valid: boolean) => void;
};
