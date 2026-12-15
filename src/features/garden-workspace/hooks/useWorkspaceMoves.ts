/*
 * Moves between the screens of the garden workspace: Actual state, the drafts, the phone
 * recap, the full calendar and the gardens list. A move away from a correction or an open
 * dialog asks first (the full calendar too), and a bed carried over opens in the draft when the draft has it.
 */

import { dayKey } from '@/domain/records/gardenHistory';
import type { BedFocus } from '@/features/actual-state/utils/gardenInspection';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import type { GardenWorkspacePage } from '@/features/gardens/utils/workspaceSession';

import type { CorrectionFlow } from './useCorrectionFlow';
import type { DraftChoice } from './useDraftChoice';
import type { InspectionMoves } from './useInspectionMoves';

export type WorkspaceMoves = {
  /** Opens the list of drafts. With a bed, the chosen draft opens on that bed. */
  openDrafts: (bedId?: string) => void;
  editPhoneBed: (bed: BedFocus) => void;
  returnToPhoneRecap: () => void;
  backFromPhoneDraft: () => void;
  changePage: (next: GardenWorkspacePage, bed?: BedFocus) => void;
  chooseGardens: () => void;
  /** Plans on a day of the full calendar, in the open draft or in one chosen first. */
  planFromFull: (date: string, title?: string) => void;
  openCalendarFromMenu: () => void;
};

type Moves = { inspection: InspectionMoves; choice: DraftChoice; correction: CorrectionFlow };

/** Moves between screens. */
export function useWorkspaceMoves(ws: Workspace, { inspection, choice, correction }: Moves): WorkspaceMoves {
  const { props, editor, action, request, guarded, setPickerBed, clearCorrection, correctionRef } = ws;
  const { setPage, setChooserOpen, setPhoneBedEdit, setPhoneInspection, setBedDraftError, setBedToOpen } = ws;
  const { leaveCorrection } = correction;

  function openDrafts(bedId?: string) {
    setPhoneInspection(undefined);
    setPhoneBedEdit(undefined);
    setBedDraftError(undefined);
    setPickerBed(bedId);
    setChooserOpen(true);
    setPage('drafts');
  }

  function editPhoneBed(bed: BedFocus) {
    guarded(async () => {
      const current = editor.current?.getCurrent() ?? ws.selectedDraft()?.document;
      const canOpen = current?.beds.some((item) => item.id === bed.id);
      setPhoneBedEdit(bed);
      setBedDraftError(undefined);
      ws.setGardenView('layout');
      setPhoneInspection(undefined);
      setPickerBed(canOpen ? undefined : bed.id);
      setBedToOpen(canOpen ? { id: bed.id } : undefined);
      setChooserOpen(!canOpen);
      setPage('drafts');
    });
  }

  function returnToPhoneRecap() {
    setPickerBed(undefined);
    setBedToOpen(undefined);
    setChooserOpen(false);
    setPhoneBedEdit(undefined);
    setBedDraftError(undefined);
    ws.setError('');
    setPage('inspect');
  }

  function backFromPhoneDraft() {
    if (action) request(() => ws.setAction(undefined));
    else if (correctionRef.current)
      leaveCorrection(() => {
        clearCorrection();
        returnToPhoneRecap();
      });
    else guarded(async () => returnToPhoneRecap());
  }

  function changePage(next: GardenWorkspacePage, bed?: BedFocus) {
    const navigate = () => {
      if (next === 'drafts') {
        const current = editor.current?.getCurrent() ?? ws.selectedDraft()?.document;
        if (bed && current?.beds.some((value) => value.id === bed.id)) {
          const enterDraftBed = () => {
            ws.setGardenView('layout');
            setBedToOpen({ id: bed.id });
            setChooserOpen(false);
            setPage('drafts');
          };
          const editingBedId = editor.current?.getEditingBedId?.();
          if (editingBedId && editingBedId !== bed.id) guarded(async () => enterDraftBed());
          else enterDraftBed();
        } else openDrafts(bed?.id);
      } else {
        setPickerBed(undefined);
        setPhoneBedEdit(undefined);
        setBedDraftError(undefined);
        ws.setRequestedPlan(undefined);
        setChooserOpen(false);
        ws.setInspectionBed(bed);
        setPage(next);
        if (bed) {
          ws.setGardenView('layout');
          const today = dayKey();
          ws.setInspection({ kind: 'empty', date: today });
          inspection.showDate(today);
        }
      }
    };
    if (next !== 'drafts' && correctionRef.current) {
      leaveCorrection(() => {
        clearCorrection();
        navigate();
      });
    } else if (action)
      request(() => {
        ws.setAction(undefined);
        navigate();
      });
    else navigate();
  }

  function chooseGardens() {
    guarded(async () => {
      if (correctionRef.current)
        leaveCorrection(() => {
          clearCorrection();
          props.onChooseGardens();
        });
      else props.onChooseGardens();
    });
  }

  function planFromFull(date: string, title?: string) {
    if (ws.selectedDraft()) {
      const bedId =
        ws.page === 'drafts' && ws.gardenView === 'layout'
          ? (editor.current?.getEditingBedId?.() ?? undefined)
          : undefined;
      choice.beginDraft('plan', { date, bedId, title, surface: 'full', manualDate: date });
    } else {
      ws.setRequestedPlan({ date, title });
      setPickerBed(undefined);
      setChooserOpen(true);
      setPage('drafts');
      ws.closeFullCalendar();
    }
  }

  function openCalendarFromMenu() {
    const openCalendar = () =>
      void ws.run(async () => {
        await ws.flushDraft();
        ws.setAction(undefined);
        ws.openFullCalendar();
      });
    // Like a page switch, the calendar asks before a changed correction is given up.
    if (correctionRef.current)
      leaveCorrection(() => {
        clearCorrection();
        setPage('inspect');
        openCalendar();
      });
    else openCalendar();
  }

  return {
    openDrafts,
    editPhoneBed,
    returnToPhoneRecap,
    backFromPhoneDraft,
    changePage,
    chooseGardens,
    planFromFull,
    openCalendarFromMenu,
  };
}
