/* What the Advice sidebar is opened with: the draft it plans into and the bed chosen for crop ideas. */

import type { DraftSource } from '@/domain/activities/drafts';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';

export type GardenAdviceSession = {
  draftId: string;
  title: string;
  reviewRevision: string;
  seedbedEvents?: readonly SeedbedEvent[];
  onPlanActivity: (key: string) => void;
};

export type CropIdeasSelection = { bedId: string; areaId?: string; date: string };

/** The garden asked about, and the history revision the upcoming work's review was read at. */
export type AdviceRequester = { gardenId: string; recordsRevision: string };

/** The draft the upcoming work is planned into, and whether it is being saved. */
export type AdviceDraft = {
  session: GardenAdviceSession;
  source?: DraftSource;
  saving: boolean;
  /** The draft's last save failed: upcoming work waits for the save retry. */
  saveFailed?: boolean;
  /** That failure is a conflict, so it waits for the saved garden to be reloaded instead. */
  saveConflict?: boolean;
};

export type GardenAdviceProps = {
  garden: GardenDocument;
  requester: AdviceRequester;
  selectedBedId: string | null;
  selection?: CropIdeasSelection;
  draft: AdviceDraft;
  onClose: () => void;
  onOpenBed: (bedId: string, areaId: string | undefined, date: string) => void;
};
