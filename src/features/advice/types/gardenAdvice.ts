/* What the Advice sidebar is opened with: the garden asked about and the bed chosen for crop ideas. */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';

export type CropIdeasSelection = { bedId: string; areaId?: string; date: string };

export type GardenAdviceProps = {
  garden: GardenDocument;
  gardenId: string;
  selectedBedId: string | null;
  selection?: CropIdeasSelection;
  onClose: () => void;
  onOpenBed: (bedId: string, areaId: string | undefined, date: string) => void;
};
