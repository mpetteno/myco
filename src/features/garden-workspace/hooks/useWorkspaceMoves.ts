/*
 * Moves between the screens of the garden workspace: Actual state, the drafts, the phone
 * recap, the full calendar and the gardens list. What a move away from a correction, an open
 * dialog or the open draft does first is its row of `leaveSteps` (utils/leaveSteps.ts),
 * and a bed carried over opens in the draft when the draft has it.
 */

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { BedFocus } from '@/features/actual-state/utils/shownState';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { firstPage } from '@/shared/navigation/address';
import type { WorkspacePage, Place } from '@/shared/navigation/address';
import { useAddress } from '@/shared/navigation/AddressProvider';
import { useWorkspaceLeaveCheck } from '@/shared/navigation/workspaceNavigationContext';
import { localDay } from '@/shared/units/days';

import type { ActualStateMoves } from './useActualStateMoves';
import type { DraftChoice } from './useDraftChoice';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'clearError'
  | 'draftEditor'
  | 'fullCalendarOpen'
  | 'leaveFullCalendar'
  | 'openFullCalendar'
  | 'openFullCalendarAt'
  | 'page'
  | 'props'
  | 'now'
  | 'send'
> &
  Pick<WorkspaceSteps, 'browserLeave' | 'saveDraftThen' | 'leave'>;

export type WorkspaceMoves = {
  editPhoneBed: (bed: BedFocus) => void;
  returnToPhoneRecap: () => void;
  backFromPhoneDraft: () => void;
  /**
   * Goes to Actual state or to the drafts, once the open forms and dialog are answered. With a
   * bed, the drafts open on it when the open draft has it, else the draft chosen next opens on it.
   */
  changePage: (next: WorkspacePage, bed?: BedFocus) => void;
  chooseGardens: () => void;
  /** Plans on a day of the full calendar, in the open draft or in one chosen first. */
  planFromFullCalendar: (date: string, title?: string) => void;
  openCalendarFromMenu: () => void;
  /** Opens an activity chosen in today's work: over the full calendar, after the page's own steps. */
  openEntryFromMenu: (entry: CalendarEntry) => void;
};

type MoveSteps = { actualState: ActualStateMoves; choice: DraftChoice };

/** Moves between screens. */
export function useWorkspaceMoves(workspace: Parts, { actualState, choice }: MoveSteps): WorkspaceMoves {
  const { props, draftEditor, saveDraftThen, leave, send } = workspace;

  const address = useAddress();
  const otherGarden = (to: Place) =>
    (to.screen === 'garden' || to.screen === 'calendar') && to.gardenId !== props.garden.id;
  // The browser's Back or Forward to an entry of another garden takes this garden's steps first, as its list does.
  // Behind the catalogue the steps could not ask: this garden shows again, in the entry the move left.
  useWorkspaceLeaveCheck(
    (to, go) => !otherGarden(to) || workspace.browserLeave('browserGarden', go),
    (to) => {
      if (!otherGarden(to)) return true;
      address.navigate(firstPage(props.garden.id), 'replace');
      return false;
    },
  );

  function editPhoneBed(bed: BedFocus) {
    saveDraftThen(async () => {
      const current = draftEditor.current?.lastSavedGarden() ?? workspace.now().openDraft?.saved?.document;
      const inDraft = !!current?.beds.some((item) => item.id === bed.id);
      send({ type: 'bedOpened', id: inDraft ? bed.id : undefined });
      send({ type: 'phoneBedEdited', bed, inDraft });
    });
  }

  function returnToPhoneRecap() {
    send({ type: 'bedOpened' });
    workspace.clearError();
    send({ type: 'phoneRecapReturned' });
  }

  function backFromPhoneDraft() {
    leave('phoneRecap', returnToPhoneRecap);
  }

  function changePage(next: WorkspacePage, bed?: BedFocus) {
    const navigate = () => {
      if (next === 'drafts') {
        const current = draftEditor.current?.lastSavedGarden() ?? workspace.now().openDraft?.saved?.document;
        if (bed && current?.beds.some((value) => value.id === bed.id)) {
          const enterDraftBed = () => {
            send({ type: 'bedOpened', id: bed.id });
            send({ type: 'draftBedEntered' });
          };
          const editingBedId = draftEditor.current?.getEditingBedId?.();
          if (editingBedId && editingBedId !== bed.id) saveDraftThen(async () => enterDraftBed());
          else enterDraftBed();
        } else send({ type: 'draftsOpened', bedId: bed?.id });
      } else {
        const today = localDay();
        send({ type: 'actualStatePageShown', bed, today });
        if (bed) actualState.showDate(today);
      }
    };
    leave(next === 'drafts' ? 'draftsPage' : 'actualStatePage', navigate);
  }

  function chooseGardens() {
    leave('gardens', props.shell.onChooseGardens);
  }

  function planFromFullCalendar(date: string, title?: string) {
    if (workspace.now().openDraft?.saved) {
      const bedId = workspace.page === 'drafts' ? (draftEditor.current?.getEditingBedId?.() ?? undefined) : undefined;
      choice.openDraftDialog('plan', { date, bedId, title, surface: 'fullCalendar', manualDate: date });
    } else {
      send({ type: 'planRequested', date, title });
      workspace.leaveFullCalendar();
    }
  }

  function openCalendarFromMenu() {
    leave('calendar', workspace.openFullCalendar);
  }

  function openEntryFromMenu(entry: CalendarEntry) {
    if (workspace.fullCalendarOpen) workspace.openFullCalendarAt(entry);
    else leave('calendar', () => workspace.openFullCalendarAt(entry));
  }

  return {
    editPhoneBed,
    returnToPhoneRecap,
    backFromPhoneDraft,
    changePage,
    chooseGardens,
    planFromFullCalendar,
    openCalendarFromMenu,
    openEntryFromMenu,
  };
}
