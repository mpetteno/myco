/*
 * What the garden workspace and a mounted garden editor pass each other. Through the bridge the
 * workspace asks an editor to finish its saves before leaving (the answer is the reason it
 * cannot, or null) and reads or replaces the garden the editor holds. A HistoryDraft is the
 * record a correction starts from. See docs/history.md, "Correct and delete history".
 */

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
  /** Hears whether an open bed's draft can be saved; only a correction needs it. */
  onValidityChange?: (valid: boolean) => void;
};
