/*
 * The state of the garden workspace beside its navigation model: the notes, the garden as
 * recorded, and the work loaded for it. Nothing here talks to the backend.
 */

import { useLayoutEffect, useRef, useState } from 'react';

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEvent } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type {
  NotesLocation,
  WorkspaceActual,
  WorkspaceNotes,
  WorkspaceWork,
} from '@/features/garden-workspace/types/workspaceTypes';
import { useLatest } from '@/shared/hooks/useLatest';
import { useToday } from '@/shared/hooks/useToday';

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

/** The tasks, recorded events and seedbed events of the garden, and today's date. */
export function useWorkspaceWork(): WorkspaceWork {
  const [tasks, setTasks] = useState<readonly PlannedTask[]>([]);
  const [events, setEvents] = useState<readonly WorkEvent[]>([]);
  const shownEvents = useLatest(events);
  const [seedbedEvents, setSeedbedEvents] = useState<readonly SeedbedEvent[]>();
  const [seedbedError, setSeedbedError] = useState(false);
  const [workLoaded, setWorkLoaded] = useState(false);
  const [workFailure, setWorkFailure] = useState('');
  const today = useToday();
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
