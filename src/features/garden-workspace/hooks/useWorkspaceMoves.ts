/*
 * Moves between the screens of the garden workspace: Actual state, the drafts, the phone
 * recap, the full calendar and the gardens list. What a move away from a correction, an open
 * dialog or the open draft does first is its row of `leaveSteps` (utils/workspaceModel.ts),
 * and a bed carried over opens in the draft when the draft has it.
 */

import type { BedFocus } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { firstPage } from '@/shared/navigation/address';
import type { GardenWorkspacePage, Place } from '@/shared/navigation/address';
import { useAddress } from '@/shared/navigation/AddressProvider';
import { useWorkspaceLeaveCheck } from '@/shared/navigation/workspaceNavigationContext';
import { localDay } from '@/shared/units/days';

import type { DraftChoice } from './useDraftChoice';
import type { InspectionMoves } from './useInspectionMoves';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'bedOpened'
  | 'clearError'
  | 'editor'
  | 'gardenView'
  | 'leaveFullCalendar'
  | 'openFullCalendar'
  | 'page'
  | 'props'
  | 'selectedDraft'
  | 'send'
> &
  Pick<WorkspaceSteps, 'browserLeave' | 'guarded' | 'leave'>;

export type WorkspaceMoves = {
  editPhoneBed: (bed: BedFocus) => void;
  returnToPhoneRecap: () => void;
  backFromPhoneDraft: () => void;
  /**
   * Goes to Actual state or to the drafts, once the open forms and dialog are answered. With a
   * bed, the drafts open on it when the open draft has it, else the draft chosen next opens on it.
   */
  changePage: (next: GardenWorkspacePage, bed?: BedFocus) => void;
  chooseGardens: () => void;
  /** Plans on a day of the full calendar, in the open draft or in one chosen first. */
  planFromFull: (date: string, title?: string) => void;
  openCalendarFromMenu: () => void;
};

type Moves = { inspection: InspectionMoves; choice: DraftChoice };

/** Moves between screens. */
export function useWorkspaceMoves(ws: Parts, { inspection, choice }: Moves): WorkspaceMoves {
  const { props, editor, guarded, leave, send, bedOpened } = ws;

  const address = useAddress();
  const otherGarden = (to: Place) =>
    (to.screen === 'garden' || to.screen === 'calendar') && to.gardenId !== props.garden.id;
  // The browser's Back or Forward to an entry of another garden takes this garden's steps first, as its list does.
  // Behind the catalogue the steps could not ask: this garden shows again, in the entry the move left.
  useWorkspaceLeaveCheck(
    (to, go) => !otherGarden(to) || ws.browserLeave('browserGarden', go),
    (to) => {
      if (!otherGarden(to)) return true;
      address.navigate(firstPage(props.garden.id), 'replace');
      return false;
    },
  );

  function editPhoneBed(bed: BedFocus) {
    guarded(async () => {
      const current = editor.current?.getCurrent() ?? ws.selectedDraft()?.document;
      const inDraft = !!current?.beds.some((item) => item.id === bed.id);
      bedOpened(inDraft ? bed.id : undefined);
      send({ type: 'phoneBedEdited', bed, inDraft });
    });
  }

  function returnToPhoneRecap() {
    bedOpened();
    ws.clearError();
    send({ type: 'phoneRecapReturned' });
  }

  function backFromPhoneDraft() {
    leave('phoneRecap', returnToPhoneRecap);
  }

  function changePage(next: GardenWorkspacePage, bed?: BedFocus) {
    const navigate = () => {
      if (next === 'drafts') {
        const current = editor.current?.getCurrent() ?? ws.selectedDraft()?.document;
        if (bed && current?.beds.some((value) => value.id === bed.id)) {
          const enterDraftBed = () => {
            bedOpened(bed.id);
            send({ type: 'draftBedEntered' });
          };
          const editingBedId = editor.current?.getEditingBedId?.();
          if (editingBedId && editingBedId !== bed.id) guarded(async () => enterDraftBed());
          else enterDraftBed();
        } else send({ type: 'draftsOpened', bedId: bed?.id });
      } else {
        const today = localDay();
        send({ type: 'inspectPageShown', bed, today });
        if (bed) inspection.showDate(today);
      }
    };
    leave(next === 'drafts' ? 'draftsPage' : 'inspectPage', navigate);
  }

  function chooseGardens() {
    leave('gardens', props.shell.onChooseGardens);
  }

  function planFromFull(date: string, title?: string) {
    if (ws.selectedDraft()) {
      const bedId =
        ws.page === 'drafts' && ws.gardenView === 'layout'
          ? (editor.current?.getEditingBedId?.() ?? undefined)
          : undefined;
      choice.beginDraft('plan', { date, bedId, title, surface: 'full', manualDate: date });
    } else {
      send({ type: 'planRequested', date, title });
      ws.leaveFullCalendar();
    }
  }

  function openCalendarFromMenu() {
    leave('calendar', ws.openFullCalendar);
  }

  return {
    editPhoneBed,
    returnToPhoneRecap,
    backFromPhoneDraft,
    changePage,
    chooseGardens,
    planFromFull,
    openCalendarFromMenu,
  };
}
