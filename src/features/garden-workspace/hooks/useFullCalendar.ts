/*
 * The full calendar of the workspace: opened and closed by the app, with the entry selected in it.
 * An entry is read when it is chosen, and the answer is dropped once another is chosen, the
 * calendar has closed or the workspace has gone. An entry chosen on another page, in today's work,
 * is read once the calendar is open.
 */

import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type {
  FullCalendarSelection,
  FullCalendarState,
  WorkspacePosition,
  WorkspaceProps,
  WorkspaceRequests,
} from '@/features/garden-workspace/types/workspaceTypes';
import { readEntry, readPhoneActivity } from '@/features/garden-workspace/utils/workspaceReads';
import { loadGarden } from '@/features/gardens/api/gardenRepository';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { isShown } from '@/shared/ui/focusIfShown';

type FullCalendarNeeds = Pick<WorkspaceRequests, 'isAlive'> &
  Pick<WorkspacePosition, 'send'> & { phoneLayout: boolean; garden: SavedGarden };

/** The full calendar, which the app opens and closes. */
export function useFullCalendar(
  props: WorkspaceProps,
  { phoneLayout, garden, isAlive, send }: FullCalendarNeeds,
): FullCalendarState {
  const navigation = useWorkspaceNavigation();
  const [fullCalendarVisited, setFullCalendarVisited] = useState(false);
  const [fullCalendarSelection, setFullCalendarSelection] = useState<FullCalendarSelection>();
  const fullCalendarOpen = props.fullCalendar.active;
  const fullCalendarOpenRef = useLatest(fullCalendarOpen);
  const latestEntryRead = useRef(0);
  // The entry to select once the calendar is open: the one chosen on another page.
  const entryToOpen = useRef<CalendarEntry>(undefined);

  if (useChanged([fullCalendarOpen]) && !fullCalendarOpen) {
    send({ type: 'fullCalendarClosed' });
    setFullCalendarSelection(undefined);
  }
  // Leaving the workspace drops the full calendar's late answers. The page is keyed by its garden
  // (AppShell), so it never sees another one.
  useEffect(
    () => () => {
      latestEntryRead.current++;
    },
    [],
  );

  function openFullCalendar() {
    entryToOpen.current = undefined;
    setFullCalendarVisited(true);
    navigation.navigate('calendar');
  }

  function closeFullCalendar() {
    latestEntryRead.current++;
    setFullCalendarSelection(undefined);
    props.fullCalendar.onBack();
  }

  function leaveFullCalendar() {
    latestEntryRead.current++;
    setFullCalendarSelection(undefined);
    props.fullCalendar.onShowGarden();
  }

  // The entry as it is now, with its garden; nothing once another was chosen or the calendar has closed.
  async function readSelection(entry: CalendarEntry): Promise<FullCalendarSelection | undefined> {
    const id = ++latestEntryRead.current;
    const [value, entryGarden] = await Promise.all([
      phoneLayout ? readPhoneActivity(entry) : readEntry(entry),
      entry.gardenId === garden.id ? Promise.resolve(garden) : loadGarden(entry.gardenId),
    ]);
    const wanted = isAlive() && fullCalendarOpenRef.current && id === latestEntryRead.current;
    return wanted ? { garden: entryGarden, value, entry } : undefined;
  }

  async function openFullCalendarEntry(entry: CalendarEntry) {
    const selection = await readSelection(entry);
    if (selection) setFullCalendarSelection(selection);
  }

  function openFullCalendarAt(entry: CalendarEntry) {
    if (fullCalendarOpen) {
      void openFullCalendarEntry(entry);
      return;
    }
    openFullCalendar();
    entryToOpen.current = entry;
  }

  const openAwaitedEntry = useEffectEvent(() => {
    const entry = entryToOpen.current;
    entryToOpen.current = undefined;
    if (entry) void openFullCalendarEntry(entry);
  });

  async function readWorkToRecord(entry: CalendarEntry) {
    const selection = await readSelection(entry);
    // Help, a menu, a plan or another view opened while it was read stays as it is.
    if (!cardInFront(entry)) return undefined;
    if (selection?.value.kind === 'planned' && selection.value.activity.status === 'planned') return selection;
    if (selection) setFullCalendarSelection(selection);
    return undefined;
  }

  if (fullCalendarOpen && !fullCalendarVisited) setFullCalendarVisited(true);
  useEffect(() => {
    // An entry still being read must not be selected in a calendar that has been closed.
    if (!fullCalendarOpen) latestEntryRead.current++;
    else openAwaitedEntry();
  }, [fullCalendarOpen]);

  return {
    fullCalendarOpen,
    fullCalendarVisited,
    fullCalendarSelection,
    fullCalendarSelectionShows: (value) => setFullCalendarSelection((current) => current && { ...current, value }),
    fullCalendarSelectionClosed: () => setFullCalendarSelection(undefined),
    openFullCalendar,
    closeFullCalendar,
    leaveFullCalendar,
    openFullCalendarEntry,
    openFullCalendarAt,
    readWorkToRecord,
  };
}

// Whether the calendar's card of `entry` is what the person sees.
function cardInFront(entry: CalendarEntry): boolean {
  const card = document.querySelector(`[data-focus-place="${entry.id}"]`);
  return !!card && isShown(card) && !document.querySelector('dialog[open]');
}
