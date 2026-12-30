/*
 * The values the screens of the workspace read, built from its parts: the model's raw events
 * become commands named for what they do. This file builds what the page draws itself, what its
 * headers read (types/workspaceHeader.ts) and the list of every screen's values; the screens of
 * the recorded garden are built in utils/recordedScreens.ts, those of the garden's work in
 * utils/workScreens.ts and the drafts screens in utils/draftScreens.ts. See
 * types/workspaceScreens.ts.
 */

import type { WorkspaceParts } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import type { PageScreen, ScreenShown, ScreenValues } from '@/features/garden-workspace/types/workspaceScreens';
import {
  correctionEditorScreen,
  draftActionsScreen,
  draftEditorScreen,
  draftsScreen,
} from '@/features/garden-workspace/utils/draftScreens';
import { actualStateScreen, phoneRecapScreen } from '@/features/garden-workspace/utils/recordedScreens';
import { notesGarden } from '@/features/garden-workspace/utils/screenGardens';
import { actionFormScreen, fullCalendarScreen } from '@/features/garden-workspace/utils/workScreens';

/** What shows, with the two facts around it that every screen reads. */
export function screenShown(parts: WorkspaceParts): ScreenShown {
  return { ...parts.shown, phoneLayout: parts.phoneLayout, active: parts.props.active !== false };
}

/** What the workspace page draws itself, around its screens. */
export function pageScreen(parts: WorkspaceParts, shown: ScreenShown): PageScreen {
  const { send, discard } = parts;
  return {
    model: parts.model,
    shown,
    data: {
      garden: parts.garden,
      draft: parts.draft,
      correction: parts.correction,
      notes: parts.notes,
      notesGarden: notesGarden(parts, shown),
      phoneVisited: parts.phoneVisited,
      fullCalendarOpen: parts.fullCalendarOpen,
      fullCalendarVisited: parts.fullCalendarVisited,
      entries: parts.entries,
      work: { loaded: parts.workLoaded, failed: parts.workError },
      care: parts.care,
    },
    commands: {
      discard: () => {
        const next = discard?.run;
        send({ type: 'discardAnswered' });
        next?.();
      },
      stay: () => send({ type: 'discardAnswered' }),
      closeNotes: parts.closeNotes,
      chooseGardens: parts.chooseGardens,
      openCalendar: parts.openCalendarFromMenu,
      openWorkEntry: parts.openEntryFromMenu,
      saveWork: parts.saveWork,
    },
  };
}

/** The page the headers read: where the workspace stands, the ways out of it and its notices. */
export function headerPage(parts: WorkspaceParts, shown: ScreenShown): HeaderPage {
  const { send, whenLeaveAllowed } = parts;
  return {
    data: {
      phoneLayout: shown.phoneLayout,
      today: parts.today,
      page: parts.page,
      gardenView: parts.gardenView,
      gardenName: parts.garden.name,
      shownState: parts.shownState,
      phoneFocus: parts.phoneFocus,
      phoneBedEdit: parts.phoneBedEdit,
      draft: parts.draft,
      correction: parts.correction,
      acting: !!parts.action,
      draftListOpen: parts.draftListOpen,
      draftListShown: shown.draftListShown,
      busy: parts.busy,
      reading: parts.dayRead.reading,
      workLoaded: parts.workLoaded,
      workError: parts.workError,
    },
    commands: {
      whenLeaveAllowed,
      chooseGardens: parts.chooseGardens,
      changePage: parts.changePage,
      changeGardenView: parts.changeGardenView,
      backFromPhoneDraft: parts.backFromPhoneDraft,
      beginPlan: (bedId) => parts.openDraftDialog('plan', { bedId }),
      openDraftList: (bedId) => send({ type: 'draftListOpened', bedId }),
      openDraftActions: () => send({ type: 'draftActionsOpened' }),
      closePhoneFocus: () => whenLeaveAllowed(() => send({ type: 'phoneFocusClosed' })),
      openNotes: parts.openNotes,
    },
    notices: {
      error: parts.bannerError,
      refreshing: parts.refreshing,
      retry: () => {
        parts.clearError();
        void parts.refresh(parts.viewingCurrentLayout ? 'todaysGarden' : 'readDayAgain');
      },
      planRequested: !!parts.requestedPlan,
      cancelPlanPrompt: () => send({ type: 'requestedPlanCancelled' }),
    },
  };
}

/** The values of the screens of the workspace. */
export function screenValues(parts: WorkspaceParts, shown: ScreenShown): ScreenValues {
  const { garden, busy, action, seedbedEvents, handleSelection } = parts;
  return {
    actualState: actualStateScreen(parts, shown),
    phoneRecap: phoneRecapScreen(parts, shown),
    fullCalendarSelection: {
      data: { gardenId: garden.id, busy, recordPending: busy || !!action, seedbedEvents },
      commands: { act: (kind, selection, garden) => handleSelection(kind, selection, 'fullCalendar', garden) },
    },
    drafts: draftsScreen(parts, shown),
    draftEditor: draftEditorScreen(parts, shown),
    correctionEditor: correctionEditorScreen(parts, shown),
    draftActions: draftActionsScreen(parts),
    fullCalendar: fullCalendarScreen(parts, shown),
    draftPlanVisible: {
      shown,
      data: { busy },
      commands: {
        close: () => parts.whenLeaveAllowed(() => parts.send({ type: 'dialogClosed' })),
      },
      heading: parts.draftPlanHeading,
    },
    actionForm: actionFormScreen(parts, shown),
  };
}
