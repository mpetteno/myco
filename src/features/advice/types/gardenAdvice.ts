/* What the Advice sidebar is opened with: the draft it plans into and the bed chosen for crop ideas. */

import type { DraftSource } from '@/domain/activities/gardenTimeline';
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

export type GardenAdviceProps = {
  garden: GardenDocument;
  gardenId: string;
  userId: string;
  selectedBedId: string | null;
  revision: string;
  session: GardenAdviceSession;
  selection?: CropIdeasSelection;
  source?: DraftSource;
  saving: boolean;
  onClose: () => void;
  onOpenBed: (bedId: string, areaId: string | undefined, date: string) => void;
};
