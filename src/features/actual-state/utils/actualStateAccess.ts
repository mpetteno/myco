/*
 * What the Actual state page lets you change on the day shown. Only the garden as it is
 * today takes composter fills, plant outcomes, bed names and notes, while work without a draft can be added
 * on any day; none is offered while the calendar is open or a day from it is under review. See docs/actual-state.md.
 */

import { sameRecord } from '@/domain/records/records';
import type { RecordVersion, RecordWithScene } from '@/domain/records/records';
import type { AddActivity, OpenItemNotes, SavePlantOutcome } from '@/features/actual-state/types/actualStatePage';
import type { SaveBedName } from '@/features/layout-editor/garden/types/bedNames';

import type { ShownState } from './shownState';

/** The changes open on the day shown; an absent handler means the change is not offered. */
export type ActualStateAccess = {
  readonly recorded?: RecordWithScene;
  /** The day is today's record, so composter fills can be recorded on it. */
  readonly isTodaysRecord: boolean;
  /** The page shows the garden as it is now. */
  readonly showsToday: boolean;
  readonly recordOutcome?: SavePlantOutcome;
  readonly renameBed?: SaveBedName;
  readonly openNotes?: OpenItemNotes;
  readonly seedbedNotes?: OpenItemNotes;
  readonly seedbedCropNotes?: OpenItemNotes;
  /** Notes the sidebar's add button opens: the seedbed's on the seedbed, otherwise the garden's. */
  readonly openSidebarNote?: OpenItemNotes;
  /** Adds work on the garden or the bed shown: on any day, as it changes nothing in the garden. */
  readonly addActivity?: AddActivity;
};

// What the page is showing, and the handlers it may offer.
type AccessScope = {
  /** The day it is, from the shared clock. */
  readonly today: string;
  readonly loading: boolean;
  /** The latest record, which the current scene shows. */
  readonly currentLayout?: RecordVersion;
  readonly showingSeedbed: boolean;
  readonly calendarOpen: boolean;
  readonly calendarReviewing: boolean;
  readonly seedbedError: boolean;
  readonly onPlantOutcome?: SavePlantOutcome;
  readonly onBedName?: SaveBedName;
  readonly onNotes?: OpenItemNotes;
  readonly onAddActivity?: AddActivity;
};

/** Works out which changes the day shown allows. */
export function actualStateAccess(shownState: ShownState, scope: AccessScope): ActualStateAccess {
  const { loading, currentLayout, calendarOpen, calendarReviewing, onNotes } = scope;
  const today = shownState.date === scope.today;
  const recorded = shownState.kind === 'recorded' ? shownState.record : undefined;
  const isTodaysRecord = sameRecord(recorded, currentLayout) && today;
  const showsToday = !loading && (isTodaysRecord || (!currentLayout && shownState.kind === 'empty' && today));
  const quiet = !calendarOpen && !calendarReviewing;
  const openNotes = showsToday && quiet ? onNotes : undefined;
  const seedbedNotes = today && !calendarReviewing ? onNotes : undefined;
  return {
    recorded,
    isTodaysRecord,
    showsToday,
    recordOutcome: showsToday && isTodaysRecord && quiet ? scope.onPlantOutcome : undefined,
    renameBed: showsToday && isTodaysRecord && quiet ? scope.onBedName : undefined,
    openNotes,
    seedbedNotes,
    seedbedCropNotes: !scope.seedbedError ? seedbedNotes : undefined,
    addActivity: quiet && !scope.showingSeedbed && offersWork(shownState) ? scope.onAddActivity : undefined,
    openSidebarNote: scope.showingSeedbed ? seedbedNotes : openNotes,
  };
}

// The garden of a day. A planned activity shown on its own has the actions of that activity instead.
function offersWork({ kind }: ShownState): boolean {
  return kind === 'recorded' || kind === 'empty';
}
