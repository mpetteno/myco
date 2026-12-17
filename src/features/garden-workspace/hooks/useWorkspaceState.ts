/*
 * The state of the garden workspace that describes what is on screen: the notes, the phone
 * screens, the page and its inspection, the garden as recorded, and the work loaded for it.
 * Nothing here talks to the backend.
 */

import { useLayoutEffect, useRef, useState } from 'react';

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { dayKey } from '@/domain/records/gardenHistory';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { useCalendarToday } from '@/features/calendar/hooks/useHarvestCalendar';
import type {
  ActivityReturn,
  NotesLocation,
  PhoneInspection,
  WorkspaceActual,
  WorkspaceNotes,
  WorkspacePhone,
  WorkspaceView,
  WorkspaceWork,
} from '@/features/garden-workspace/types/workspaceTypes';
import { readGardenView } from '@/features/gardens/utils/workspaceSession';
import type { GardenView } from '@/features/gardens/utils/workspaceSession';
import { useLatest } from '@/shared/hooks/useLatest';
import type { GardenWorkspacePage, GardenWorkspaceView, Place } from '@/shared/navigation/address';
import { useAddress } from '@/shared/navigation/AddressProvider';

/** The notes panel, and the focus it gives back when it closes. */
export function useWorkspaceNotes(): WorkspaceNotes {
  const [notes, setNotes] = useState<NotesLocation>();
  const [externalNoteRevision, setExternalNoteRevision] = useState(0);
  const notesOrigin = useRef<HTMLElement>(null);

  function openNotes(location: NotesLocation, origin?: HTMLElement) {
    notesOrigin.current = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setNotes(location);
  }

  useLayoutEffect(() => {
    if (notes || !notesOrigin.current) return;
    const origin = notesOrigin.current;
    notesOrigin.current = null;
    if (origin.isConnected && !origin.closest('[hidden], [inert]')) origin.focus({ preventScroll: true });
  }, [notes]);

  return { notes, setNotes, externalNoteRevision, setExternalNoteRevision, openNotes };
}

/**
 * The page, the screen and the inspection. They start at the page, view and draft the address
 * names for this garden; under an address that names none, as the catalogue's, where the
 * workspace was left in this tab.
 */
export function useWorkspaceView(userId: string, gardenId: string): WorkspaceView {
  const { place } = useAddress();
  const [initialView] = useState(() => startingView(place, gardenId, readGardenView(userId, gardenId)));
  const [page, setPage] = useState<GardenWorkspacePage>(initialView?.page ?? 'inspect');
  const [gardenView, setGardenView] = useState<GardenWorkspaceView>(initialView?.view ?? 'layout');
  const [inspection, setInspection] = useState<GardenInspection>({ kind: 'empty', date: dayKey() });
  const [activityReturn, setActivityReturn] = useState<ActivityReturn>();
  const inspectionRef = useLatest(inspection);
  const [inspectionBed, setInspectionBed] = useState<BedFocus>();
  return {
    initialView,
    page,
    setPage,
    gardenView,
    setGardenView,
    inspection,
    setInspection,
    inspectionRef,
    activityReturn,
    setActivityReturn,
    inspectionBed,
    setInspectionBed,
  };
}

/** The phone screens: the recap opened on a bed or a composter, and the bed whose draft is chosen. */
export function usePhoneWorkspace(phone: boolean, initialView: GardenView | undefined): WorkspacePhone {
  const [phoneVisited, setPhoneVisited] = useState(phone);
  if (phone && !phoneVisited) setPhoneVisited(true);
  const [phoneInspection, setPhoneInspection] = useState<PhoneInspection | undefined>(() =>
    phone && initialView?.phoneMap ? {} : undefined,
  );
  const [phoneBedEdit, setPhoneBedEdit] = useState<BedFocus>();
  const [bedDraftError, setBedDraftError] = useState<string>();
  return {
    phone,
    phoneVisited,
    phoneInspection,
    setPhoneInspection,
    phoneBedEdit,
    setPhoneBedEdit,
    bedDraftError,
    setBedDraftError,
  };
}

/** The garden's settings and the garden as last recorded, empty until the record is read. */
export function useActualState(garden: SavedGarden): WorkspaceActual {
  const [metadata, setMetadata] = useState(garden);
  const [actualGarden, setActualGarden] = useState(() => ({ ...garden, beds: [] as SavedGarden['beds'] }));
  const [actualRecord, setActualRecord] = useState<GardenEventSnapshot>();
  const [actualReadError, setActualReadError] = useState(false);
  const [actualAttempt, setActualAttempt] = useState(0);
  return {
    metadata,
    setMetadata,
    actualGarden,
    setActualGarden,
    actualRecord,
    setActualRecord,
    actualReadError,
    setActualReadError,
    actualAttempt,
    setActualAttempt,
  };
}

/** The tasks, recorded events and seedbed events of the garden, and today's date while the workspace shows. */
export function useWorkspaceWork(active: boolean): WorkspaceWork {
  const [tasks, setTasks] = useState<readonly PlannedTask[]>([]);
  const [events, setEvents] = useState<readonly WorkEvent[]>([]);
  const shownEvents = useLatest(events);
  const [seedbedEvents, setSeedbedEvents] = useState<readonly SeedbedEvent[]>();
  const [seedbedError, setSeedbedError] = useState(false);
  const [workLoaded, setWorkLoaded] = useState(false);
  const [workFailure, setWorkFailure] = useState('');
  const today = useCalendarToday(active);
  return {
    today,
    tasks,
    setTasks,
    events,
    setEvents,
    eventsNow: () => shownEvents.current,
    seedbedEvents,
    setSeedbedEvents,
    seedbedError,
    setSeedbedError,
    workLoaded,
    setWorkLoaded,
    workError: !!workFailure,
    workFailure,
    setWorkFailure,
  };
}

// Where the workspace starts: what the address says of this garden, else where the tab left it.
function startingView(place: Place, gardenId: string, left: GardenView | undefined): GardenView | undefined {
  if (place.screen !== 'garden' || place.gardenId !== gardenId) return left;
  return { page: place.page, view: place.view, draftId: place.draftId, phoneMap: left?.phoneMap ?? false };
}
