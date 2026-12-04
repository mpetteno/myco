import type { ReactNode } from 'react';
import type { GardenInspection } from './gardenTimeline';
import type { SeedbedEvent } from '../seedbed/recordedSeedbed';

export type EditorCalendar = {
  open: boolean;
  reviewing: boolean;
  preview?: GardenInspection;
  seedbedEvents?: SeedbedEvent[];
  toggle: (bedId?: string) => void;
  close: () => void;
  panel: ReactNode;
};
