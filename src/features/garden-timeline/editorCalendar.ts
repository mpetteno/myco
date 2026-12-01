import type { ReactNode } from 'react';
import type { GardenInspection } from './gardenTimeline';

export type EditorCalendar = {
  open: boolean;
  reviewing: boolean;
  preview?: GardenInspection;
  toggle: (bedId?: string) => void;
  close: () => void;
  panel: ReactNode;
};
