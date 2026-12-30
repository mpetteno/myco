/*
 * Which screen of the garden workspace shows, and what the screens derive from the work:
 * the calendar entries, the note targets, the plant statistics and the drafts that can be
 * closed. The address follows the page, the open draft and the view of Actual state.
 * See docs/architecture.md, "Addresses".
 */

import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';

import { combineWork } from '@/domain/calendar/calendarEntries';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { noteTargets } from '@/domain/notes/notes';
import type { NoteTarget } from '@/domain/notes/notes';
import { lifecycleStatistics } from '@/domain/records/plantOutcomes';
import type { LifecycleStatistics } from '@/domain/records/plantOutcomes';
import type { ListedRecord, RecordWithScene } from '@/domain/records/records';
import { latestRecorded, sameRecord } from '@/domain/records/records';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { WorkspaceShown } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import { addressParts, shown } from '@/features/garden-workspace/utils/workspaceModel';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useAddress } from '@/shared/navigation/AddressProvider';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'action'
  | 'actualGarden'
  | 'actualReadError'
  | 'actualReadFailure'
  | 'actualRecord'
  | 'busy'
  | 'draftListOpen'
  | 'correction'
  | 'discard'
  | 'openDraft'
  | 'draftError'
  | 'error'
  | 'records'
  | 'fullCalendarOpen'
  | 'gardenView'
  | 'shownState'
  | 'notes'
  | 'page'
  | 'phoneLayout'
  | 'phoneFocus'
  | 'props'
  | 'restoreDraftId'
  | 'seedbedError'
  | 'seedbedEvents'
  | 'activities'
  | 'today'
  | 'workError'
  | 'workFailure'
  | 'workLoaded'
>;

export type WorkspaceDisplay = WorkspaceShown & {
  /** What shows, as one value. */
  shown: WorkspaceShown;
  closableDraftIds: ReadonlySet<string>;
  currentRecord: ListedRecord | null;
  entries: readonly CalendarEntry[];
  targets: readonly NoteTarget[];
  /** The garden as recorded matches the latest record. */
  currentRecap: boolean;
  statistics: LifecycleStatistics;
  shownStatistics: LifecycleStatistics;
  /** The record shown, when it is the latest: plant outcomes are saved on it. */
  latestRecordShown: RecordWithScene | undefined;
  locationsUnavailable: boolean;
  draftPlanHeading: RefObject<HTMLHeadingElement | null>;
  /** What the workspace says went wrong, in a banner; the open editor shows its own save's failure. */
  bannerError?: string;
  viewingCurrentLayout: boolean;
};

/** What each screen shows. */
export function useWorkspaceDisplay(workspace: Parts): WorkspaceDisplay {
  const { t } = useI18n();
  const display = useCatalogueText();
  const draftPlanHeading = useRef<HTMLHeadingElement>(null);
  const { place, navigate } = useAddress();
  const { props, phoneLayout, page, restoreDraftId } = workspace;
  const { activities, records, today, seedbedEvents, workLoaded, workError, shownState, fullCalendarOpen } = workspace;
  const { actualGarden, actualRecord } = workspace;
  const around = {
    phoneLayout,
    active: props.active !== false,
    fullCalendarOpen,
    busy: workspace.busy,
  };
  const screen = shown(workspace, around);
  const address = addressParts(workspace, around);

  const pendingDraftIds = new Set(
    activities.filter((activity) => activity.status === 'planned').map((activity) => activity.sourceDraftId),
  );
  // A draft can be closed once something from it is recorded, by a completed activity or by
  // recording it without scheduling, and nothing from it is still planned.
  const closableDraftIds = new Set<string>();
  if (workLoaded && !workError) {
    const recorded = [
      ...activities.filter((activity) => activity.status === 'completed'),
      ...records.filter((record) => !record.deleted),
    ];
    for (const { sourceDraftId } of recorded) {
      if (sourceDraftId && !pendingDraftIds.has(sourceDraftId)) closableDraftIds.add(sourceDraftId);
    }
  }
  const currentRecord = latestRecorded(records, today);
  // Kept by hand: it joins every activity with its record.
  const entries = useMemo(() => combineWork(activities, records, today), [activities, records, today]);
  const targets = noteTargets(actualGarden, (area) => display.area(area, t), {
    events: seedbedEvents ?? [],
    today,
    plantName: display.crop,
  });
  const currentRecap = sameRecord(actualRecord, currentRecord);
  // Kept by hand: it counts the plants of every record.
  const statistics = useMemo(
    () => lifecycleStatistics(today, records, seedbedEvents ?? [], activities),
    [today, records, seedbedEvents, activities],
  );
  // Kept by hand: it counts the plants of every record up to the day shown.
  const shownStatistics = useMemo(
    () =>
      shownState.date === today
        ? statistics
        : lifecycleStatistics(shownState.date, records, seedbedEvents ?? [], activities),
    [today, shownState.date, records, seedbedEvents, activities, statistics],
  );
  const latestRecordShown =
    shownState.kind === 'recorded' && sameRecord(shownState.record, currentRecord) ? shownState.record : undefined;

  const locationsUnavailable =
    !workLoaded ||
    workError ||
    workspace.actualReadError ||
    workspace.seedbedError ||
    (!!currentRecord && !currentRecap);
  // In Drafts on a computer nothing else says that the garden as last recorded was not read, and
  // nothing else reads it again: Actual state has the Refresh of its calendar, a phone its recap.
  const recordUnreadInDrafts = page === 'drafts' && !phoneLayout;
  const { draftPlanVisible } = screen;
  // The address of this garden follows the page, the open draft and the view of Actual state,
  // in the same history entry. It waits while the draft the address names is still being opened,
  // until the person opens the list of drafts or another page.
  const onGarden = place.screen === 'garden' && place.gardenId === props.garden.id;
  const { view, draftId } = address;
  const waiting = page === 'drafts' && !workspace.draftListOpen && restoreDraftId !== undefined;
  useEffect(() => {
    if (!onGarden || waiting) return;
    navigate({ screen: 'garden', gardenId: props.garden.id, page, view, draftId }, 'replace');
  }, [onGarden, place, navigate, props.garden.id, page, view, draftId, waiting]);
  useEffect(() => {
    if (draftPlanVisible) draftPlanHeading.current?.focus({ preventScroll: true });
  }, [draftPlanVisible]);

  return {
    closableDraftIds,
    currentRecord,
    entries,
    targets,
    currentRecap: !!currentRecap,
    statistics,
    shownStatistics,
    latestRecordShown,
    locationsUnavailable,
    draftPlanHeading,
    shown: screen,
    ...screen,
    bannerError:
      workspace.error ||
      workspace.workFailure ||
      (recordUnreadInDrafts ? workspace.actualReadFailure : '') ||
      (workspace.draftError && !screen.editorActive ? errorText(workspace.draftError, t) : undefined),
    viewingCurrentLayout:
      page === 'actualState' &&
      shownState.kind === 'recorded' &&
      sameRecord(shownState.record, currentRecord) &&
      shownState.date === today,
  };
}
