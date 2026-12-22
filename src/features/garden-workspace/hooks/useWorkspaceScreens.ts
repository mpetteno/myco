/*
 * Which screen of the garden workspace shows, and what the screens derive from the work:
 * the calendar entries, the note targets, the plant statistics and the drafts that can be
 * closed. The address follows the page, the open draft and the view of Actual state.
 * See docs/architecture.md, "Addresses".
 */

import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';

import { combineWork } from '@/domain/activities/activities';
import type { CalendarEntry, ListedRecord } from '@/domain/activities/activities';
import { latestRecorded, sameRecord } from '@/domain/activities/gardenTimeline';
import { noteTargets } from '@/domain/notes/noteModel';
import type { NoteTarget } from '@/domain/notes/noteModel';
import { lifecycleStatistics } from '@/domain/records/plantOutcomes';
import type { LifecycleStatistics } from '@/domain/records/plantOutcomes';
import type { RecordWithScene } from '@/domain/records/records';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { WorkspaceShown } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import { addressOf, shown } from '@/features/garden-workspace/utils/workspaceModel';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useAddress } from '@/shared/navigation/AddressProvider';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'action'
  | 'actualGarden'
  | 'actualReadError'
  | 'actualRecord'
  | 'busy'
  | 'chooserOpen'
  | 'correction'
  | 'discard'
  | 'draft'
  | 'draftError'
  | 'error'
  | 'records'
  | 'fullOpen'
  | 'gardenView'
  | 'inspection'
  | 'notes'
  | 'page'
  | 'phone'
  | 'phoneInspection'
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

export type WorkspaceScreens = WorkspaceShown & {
  /** What shows, as one value. */
  shown: WorkspaceShown;
  closableDraftIds: ReadonlySet<string>;
  currentRecord: ListedRecord | null;
  entries: readonly CalendarEntry[];
  targets: readonly NoteTarget[];
  /** The garden as recorded matches the latest record. */
  currentRecap: boolean;
  statistics: LifecycleStatistics;
  inspectedStatistics: LifecycleStatistics;
  /** The inspected record, when it is the latest: plant outcomes are saved on it. */
  currentInspection: RecordWithScene | undefined;
  locationsUnavailable: boolean;
  plannerHeading: RefObject<HTMLHeadingElement | null>;
  feedbackMessage: string | false | null;
  viewingCurrentLayout: boolean;
};

/** What each screen shows. */
export function useWorkspaceScreens(ws: Parts): WorkspaceScreens {
  const { t } = useI18n();
  const display = useCatalogueText();
  const plannerHeading = useRef<HTMLHeadingElement>(null);
  const { place, navigate } = useAddress();
  const { props, phone, page, draft, correction, restoreDraftId } = ws;
  const { activities, records, today, seedbedEvents, workLoaded, workError, inspection, notes, fullOpen } = ws;
  const { actualGarden, actualRecord } = ws;
  const around = {
    phone,
    active: props.active !== false,
    notes: !!notes,
    fullOpen,
    busy: ws.busy,
    draftId: draft?.id,
    correcting: !!correction,
  };
  const screen = shown(ws, around);
  const address = addressOf(ws, around);

  const pendingDraftIds = new Set(
    activities.filter((activity) => activity.status === 'planned').map((activity) => activity.sourceDraftId),
  );
  const closableDraftIds = new Set<string>();
  if (workLoaded && !workError) {
    for (const activity of activities) {
      if (activity.status === 'completed' && activity.sourceDraftId && !pendingDraftIds.has(activity.sourceDraftId))
        closableDraftIds.add(activity.sourceDraftId);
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
  const inspectedStatistics = useMemo(
    () =>
      inspection.date === today
        ? statistics
        : lifecycleStatistics(inspection.date, records, seedbedEvents ?? [], activities),
    [today, inspection.date, records, seedbedEvents, activities, statistics],
  );
  const currentInspection =
    inspection.kind === 'recorded' && sameRecord(inspection.record, currentRecord) ? inspection.record : undefined;

  const locationsUnavailable =
    !workLoaded || workError || ws.actualReadError || ws.seedbedError || (!!currentRecord && !currentRecap);
  const { standalonePlanner } = screen;
  // The address of this garden follows the page, the open draft and the view of Actual state,
  // in the same history entry. It waits while the draft the address names is still being opened,
  // until the person opens the picker or another page.
  const onGarden = place.screen === 'garden' && place.gardenId === props.garden.id;
  const { view, draftId } = address;
  const waiting = page === 'drafts' && !ws.chooserOpen && restoreDraftId !== undefined;
  useEffect(() => {
    if (!onGarden || waiting) return;
    navigate({ screen: 'garden', gardenId: props.garden.id, page, view, draftId }, 'replace');
  }, [onGarden, place, navigate, props.garden.id, page, view, draftId, waiting]);
  useEffect(() => {
    if (standalonePlanner) plannerHeading.current?.focus({ preventScroll: true });
  }, [standalonePlanner]);

  return {
    closableDraftIds,
    currentRecord,
    entries,
    targets,
    currentRecap: !!currentRecap,
    statistics,
    inspectedStatistics,
    currentInspection,
    locationsUnavailable,
    plannerHeading,
    shown: screen,
    ...screen,
    feedbackMessage:
      ws.error || ws.workFailure || (!screen.editorActive && ws.draftError && errorText(ws.draftError, t)),
    viewingCurrentLayout:
      page === 'inspect' &&
      inspection.kind === 'recorded' &&
      sameRecord(inspection.record, currentRecord) &&
      inspection.date === today,
  };
}
