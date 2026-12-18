/*
 * What the Actual state page lets you change on the inspected day. Only the garden as it is
 * today takes composter changes, plant outcomes and notes, and none while the calendar is open
 * or a day from it is under review. See docs/history.md.
 */

import { sameRecord } from '@/domain/activities/gardenTimeline';
import type { RecordVersion } from '@/domain/activities/gardenTimeline';
import type { OpenItemNotes } from '@/domain/notes/noteModel';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { SavePlantOutcome } from '@/domain/records/plantOutcomes';
import type { InspectionComposters } from '@/features/actual-state/types/inspectionPage';

import type { GardenInspection } from './gardenInspection';

/** The changes open on the inspected day; an absent handler means the change is not offered. */
export type InspectionAccess = {
  readonly recorded?: GardenEventSnapshot;
  /** The day is today's record, so composter fills can be recorded on it. */
  readonly canRecordFill: boolean;
  /** The page shows the garden as it is now. */
  readonly currentScene: boolean;
  readonly saveComposters?: InspectionComposters['onSave'];
  readonly recordOutcome?: SavePlantOutcome;
  readonly openNotes?: OpenItemNotes;
  readonly seedbedNotes?: OpenItemNotes;
  readonly cropNotes?: OpenItemNotes;
  /** Notes the sidebar's add button opens: the seedbed's on the seedbed, otherwise the garden's. */
  readonly openSidebarNote?: OpenItemNotes;
};

// What the page is showing, and the handlers it may offer.
type AccessScope = {
  /** The day it is, from the shared clock. */
  readonly today: string;
  readonly loading: boolean;
  /** The latest record, which the current scene shows. */
  readonly currentLayout?: RecordVersion;
  readonly inBed: boolean;
  readonly showingSeedbed: boolean;
  readonly calendarOpen: boolean;
  readonly calendarReviewing: boolean;
  readonly seedbedError: boolean;
  readonly onSaveComposters?: InspectionComposters['onSave'];
  readonly onPlantOutcome?: SavePlantOutcome;
  readonly onNotes?: OpenItemNotes;
};

/** Works out which changes the inspected day allows. */
export function inspectionAccess(inspection: GardenInspection, scope: AccessScope): InspectionAccess {
  const { loading, currentLayout, calendarOpen, calendarReviewing, onNotes } = scope;
  const today = inspection.date === scope.today;
  const recorded = inspection.kind === 'recorded' ? inspection.event : undefined;
  const canRecordFill = sameRecord(recorded, currentLayout) && today;
  const currentScene = !loading && (canRecordFill || (!currentLayout && inspection.kind === 'empty' && today));
  const quiet = !calendarOpen && !calendarReviewing;
  const openNotes = currentScene && quiet ? onNotes : undefined;
  const seedbedNotes = today && !calendarReviewing ? onNotes : undefined;
  return {
    recorded,
    canRecordFill,
    currentScene,
    saveComposters: currentScene && !scope.inBed && !scope.showingSeedbed && quiet ? scope.onSaveComposters : undefined,
    recordOutcome: currentScene && canRecordFill && quiet ? scope.onPlantOutcome : undefined,
    openNotes,
    seedbedNotes,
    cropNotes: !scope.seedbedError ? seedbedNotes : undefined,
    openSidebarNote: scope.showingSeedbed ? seedbedNotes : openNotes,
  };
}
