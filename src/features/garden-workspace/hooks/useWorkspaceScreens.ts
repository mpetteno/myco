/*
 * Which screen of the garden workspace shows, and what the screens derive from the work:
 * the calendar entries, the note targets, the plant statistics and the drafts that can be
 * closed. The address follows the page, the open draft and the view of Actual state, and where the workspace
 * is left is kept in this tab too (workspaceSession.ts).
 * See docs/architecture.md, "Addresses".
 */

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';

import { latestRecorded } from '@/domain/activities/gardenTimeline';
import { combineWork } from '@/domain/activities/workModel';
import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import { noteTargets } from '@/domain/notes/noteModel';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { dayKey } from '@/domain/records/gardenHistory';
import { lifecycleStatistics } from '@/domain/records/plantOutcomes';
import type { LifecycleStatistics } from '@/domain/records/plantOutcomes';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { Workspace, WorkspaceAction } from '@/features/garden-workspace/types/workspaceTypes';
import { writeGardenView } from '@/features/gardens/utils/workspaceSession';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useAddress } from '@/shared/navigation/AddressProvider';

export type WorkspaceScreens = {
  closableDraftIds: ReadonlySet<string>;
  currentEvent: WorkEvent | null;
  entries: readonly WorkEntry[];
  targets: readonly NoteTarget[];
  /** The garden as recorded matches the latest record. */
  currentRecap: boolean;
  statistics: LifecycleStatistics;
  inspectedStatistics: LifecycleStatistics;
  /** The inspected record, when it is the latest: plant outcomes are saved on it. */
  currentInspection: GardenEventSnapshot | undefined;
  locationsUnavailable: boolean;
  /** The plan of the open draft fills the workspace. */
  standalonePlanner: boolean;
  plannerHeading: RefObject<HTMLHeadingElement | null>;
  phoneVisible: boolean;
  inspectionVisible: boolean;
  draftVisible: boolean;
  /** Where a dialog shows inside a screen instead of on its own. */
  inline: WorkspaceAction['surface'];
  editorActive: boolean;
  editorHidden: boolean;
  feedbackMessage: string | false | null;
  viewingCurrentLayout: boolean;
};

/** What each screen shows. */
export function useWorkspaceScreens(ws: Workspace): WorkspaceScreens {
  const { t } = useI18n();
  const display = useCatalogueText();
  const plannerHeading = useRef<HTMLHeadingElement>(null);
  const { place, navigate } = useAddress();
  const { props, phone, page, gardenView, draft, chooserOpen, correction, phoneInspection, restoreDraftId } = ws;
  const { tasks, events, today, seedbedEvents, workLoaded, workError, inspection, action, notes, fullOpen } = ws;
  const { actualGarden, actualRecord } = ws;

  const openDraftId = page === 'drafts' && !chooserOpen && !correction ? draft?.id : undefined;
  const phoneMap = !!phoneInspection && !phoneInspection.composterId;

  const pendingDraftIds = new Set(tasks.filter((task) => task.status === 'planned').map((task) => task.sourceDraftId));
  const closableDraftIds = new Set<string>();
  if (workLoaded && !workError) {
    for (const task of tasks) {
      if (task.status === 'completed' && task.sourceDraftId && !pendingDraftIds.has(task.sourceDraftId))
        closableDraftIds.add(task.sourceDraftId);
    }
  }
  const currentEvent = latestRecorded(events);
  const entries = useMemo(() => combineWork(tasks, events, today), [tasks, events, today]);
  const targets = useMemo(
    () =>
      noteTargets(
        actualGarden,
        (area) => (area.kind === 'unplanted' && area.name ? area.name : display.area(area, t)),
        { events: seedbedEvents ?? [], today, plantName: display.plant },
      ),
    [actualGarden, seedbedEvents, today, display, t],
  );
  const currentRecap =
    actualRecord &&
    currentEvent &&
    actualRecord.id === currentEvent.id &&
    actualRecord.eventVersion === currentEvent.eventVersion;
  const statistics = useMemo(
    () => lifecycleStatistics(today, events, seedbedEvents ?? [], tasks),
    [today, events, seedbedEvents, tasks],
  );
  const inspectedStatistics = useMemo(
    () =>
      inspection.date === today ? statistics : lifecycleStatistics(inspection.date, events, seedbedEvents ?? [], tasks),
    [today, inspection.date, events, seedbedEvents, tasks, statistics],
  );
  const currentInspection =
    inspection.kind === 'recorded' && inspection.event.eventVersion === currentEvent?.eventVersion
      ? inspection.event
      : undefined;

  const locationsUnavailable =
    !workLoaded || workError || ws.actualReadError || ws.seedbedError || (!!currentEvent && !currentRecap);
  const standalonePlanner = action?.kind === 'plan' && !!draft && (action.surface !== 'full' || fullOpen);
  useLayoutEffect(() => {
    if (page === 'drafts' && restoreDraftId) return;
    writeGardenView(ws.userId, props.garden.id, { page, view: gardenView, draftId: openDraftId, phoneMap });
  }, [ws.userId, props.garden.id, page, gardenView, openDraftId, phoneMap, restoreDraftId]);
  // The address of this garden follows the page, the open draft and the view of Actual state,
  // in the same history entry. It waits while the draft the address names is still being opened.
  const onGarden = place.screen === 'garden' && place.gardenId === props.garden.id;
  const addressView = page === 'inspect' ? gardenView : 'layout';
  useEffect(() => {
    if (!onGarden || (page === 'drafts' && restoreDraftId)) return;
    navigate({ screen: 'garden', gardenId: props.garden.id, page, view: addressView, draftId: openDraftId }, 'replace');
  }, [onGarden, place, navigate, props.garden.id, page, addressView, openDraftId, restoreDraftId]);
  useEffect(() => {
    if (standalonePlanner) plannerHeading.current?.focus({ preventScroll: true });
  }, [standalonePlanner]);
  const phoneVisible = phone && !phoneInspection && page === 'inspect' && !notes && !fullOpen && !standalonePlanner;
  const inspectionVisible = page === 'inspect' && !phoneVisible && !notes && !fullOpen && !standalonePlanner;
  const editorActive =
    props.active !== false &&
    !notes &&
    !fullOpen &&
    !ws.busy &&
    page === 'drafts' &&
    !correction &&
    !action &&
    !ws.discard &&
    !chooserOpen;

  return {
    closableDraftIds,
    currentEvent,
    entries,
    targets,
    currentRecap: !!currentRecap,
    statistics,
    inspectedStatistics,
    currentInspection,
    locationsUnavailable,
    standalonePlanner,
    plannerHeading,
    phoneVisible,
    inspectionVisible,
    draftVisible: page === 'drafts' && !notes && !fullOpen && !standalonePlanner,
    inline: action?.surface && ['copy', 'rename', 'revise'].includes(action.kind) ? action.surface : undefined,
    editorActive,
    editorHidden: !!notes || fullOpen || !!action || !!ws.discard || !!chooserOpen,
    feedbackMessage: ws.error || ws.workFailure || (!editorActive && ws.draftError),
    viewingCurrentLayout:
      page === 'inspect' &&
      inspection.kind === 'recorded' &&
      inspection.event.id === currentEvent?.id &&
      inspection.date === dayKey(),
  };
}
