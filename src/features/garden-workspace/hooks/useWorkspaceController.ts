/*
 * Puts the hooks of the garden workspace together: its state, the steps its actions are
 * made of, the actions and what each screen shows. GardenTimelinePage.tsx draws the result,
 * and the headers read part of it through workspacePageContext.ts.
 */

import type { GardenSettingsOptions } from '@/features/garden-workspace/types/gardenSettings';
import type { Workspace, WorkspaceProps, WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import type { EditorContext } from '@/features/gardens/utils/workspaceSession';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { storageError } from '@/shared/errors/gardenErrors';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';

import { useActionSubmit } from './useActionSubmit';
import type { ActionSubmit } from './useActionSubmit';
import { useCorrectionFlow } from './useCorrectionFlow';
import type { CorrectionFlow } from './useCorrectionFlow';
import { useDraftChoice } from './useDraftChoice';
import type { DraftChoice } from './useDraftChoice';
import { useCorrection, useDraftList, useDraftSelection, useWorkspaceDialogs } from './useDraftState';
import { useDraftSubmits } from './useDraftSubmits';
import { useEditorReturn } from './useEditorReturn';
import { useInspectionMoves } from './useInspectionMoves';
import type { InspectionMoves } from './useInspectionMoves';
import { useRecordSubmits } from './useRecordSubmits';
import { useWorkspaceMoves } from './useWorkspaceMoves';
import type { WorkspaceMoves } from './useWorkspaceMoves';
import { useWorkspaceRefresh } from './useWorkspaceRefresh';
import type { WorkspaceRefresh } from './useWorkspaceRefresh';
import { useFullCalendar, useWorkspaceHistory, useWorkspaceRequests } from './useWorkspaceRequests';
import { useWorkspaceSaves } from './useWorkspaceSaves';
import type { WorkspaceSaves } from './useWorkspaceSaves';
import { useWorkspaceScreens } from './useWorkspaceScreens';
import type { WorkspaceScreens } from './useWorkspaceScreens';
import {
  useActualState,
  usePhoneWorkspace,
  useWorkspaceNotes,
  useWorkspaceView,
  useWorkspaceWork,
} from './useWorkspaceState';
import { useWorkspaceSteps } from './useWorkspaceSteps';
import type { WorkspacePage } from './workspacePageContext';

/** What the garden workspace shows and does. */
export type WorkspaceScreen = Workspace &
  InspectionMoves &
  WorkspaceRefresh &
  DraftChoice &
  CorrectionFlow &
  WorkspaceMoves &
  ActionSubmit &
  WorkspaceSaves &
  WorkspaceScreens & {
    settings: GardenSettingsOptions;
    /** How the draft and correction editors say whether they show the garden or a bed. */
    reportEditorContext: (context: EditorContext) => void;
    /** The value the headers read, without the markup the page adds to it. */
    workspacePage: Omit<WorkspacePage, 'feedback' | 'planPrompt'>;
  };

/** The workspace of one garden. */
export function useWorkspaceController(props: WorkspaceProps): WorkspaceScreen {
  const phone = usePhoneLayout();
  const userId = useSignedInUser().id;
  const view = useWorkspaceView(userId, props.garden.id);
  const actual = useActualState(props.garden);
  const work = useWorkspaceWork(props.active !== false);
  const requests = useWorkspaceRequests(props.garden.id);
  const dialogs = useWorkspaceDialogs();
  const state: WorkspaceState = {
    props,
    userId,
    ...useWorkspaceNotes(),
    ...view,
    ...usePhoneWorkspace(phone, view.initialView),
    ...actual,
    ...work,
    ...useDraftList(view.initialView?.draftId),
    ...useDraftSelection(),
    ...useCorrection(),
    ...requests,
    ...dialogs,
    ...useFullCalendar(props, {
      phone,
      metadata: actual.metadata,
      isAlive: requests.isAlive,
      setAction: dialogs.setAction,
    }),
    ...useWorkspaceHistory(actual.metadata.id, work.events, work.today),
  };
  const ws: Workspace = { ...state, ...useWorkspaceSteps(state) };

  const inspectionMoves = useInspectionMoves(ws);
  const refresh = useWorkspaceRefresh(ws, inspectionMoves);
  const choice = useDraftChoice(ws, refresh);
  const correction = useCorrectionFlow(ws);
  const moves = useWorkspaceMoves(ws, { inspection: inspectionMoves, choice, correction });
  const drafts = useDraftSubmits(ws, inspectionMoves);
  const records = useRecordSubmits(ws, inspectionMoves);
  const submit = useActionSubmit(ws, { drafts, records, choice, correction, refresh });
  const saves = useWorkspaceSaves(ws, inspectionMoves, refresh);
  const screens = useWorkspaceScreens(ws);
  const reportEditorContext = useEditorReturn(
    ws.page === 'drafts' && ws.gardenView === 'layout' && !ws.chooserOpen && !!(ws.draft || ws.correction),
    props.onEditorContextChange,
  );

  const settings: GardenSettingsOptions = {
    garden: ws.metadata,
    userId,
    onSaved: (value) => {
      ws.setMetadata(value);
      props.onSaved(value);
    },
    onDelete: async (value) => {
      if (ws.correctionRef.current && ws.correctionUnsaved()) throw storageError('timeline.discardHelp');
      await ws.flushDraft();
      await props.onDeleteGarden(value);
    },
    onLeave: async (value) => {
      if (ws.correctionRef.current && ws.correctionUnsaved()) throw storageError('timeline.discardHelp');
      await ws.flushDraft();
      await props.onLeaveGarden(value);
    },
    onReload: async () => {
      if (ws.correctionRef.current && ws.correctionUnsaved()) throw storageError('timeline.discardHelp');
      await ws.flushDraft();
      await props.onReload();
    },
  };

  const workspacePage: WorkspaceScreen['workspacePage'] = {
    phone,
    page: ws.page,
    gardenView: ws.gardenView,
    metadata: ws.metadata,
    inspection: ws.inspection,
    phoneInspection: ws.phoneInspection,
    phoneBedEdit: ws.phoneBedEdit,
    draft: ws.draft,
    correction: ws.correction,
    acting: !!ws.action,
    chooserOpen: ws.chooserOpen,
    busy: ws.busy,
    reading: ws.reading,
    workLoaded: ws.workLoaded,
    workError: ws.workError,
    request: ws.request,
    chooseGardens: moves.chooseGardens,
    openCalendarFromMenu: moves.openCalendarFromMenu,
    changePage: moves.changePage,
    changeGardenView: inspectionMoves.changeGardenView,
    backFromPhoneDraft: moves.backFromPhoneDraft,
    beginPlan: (bedId) => choice.beginDraft('plan', { bedId }),
    openDraftPicker: (bedId) => {
      ws.setPickerBed(bedId);
      ws.setBedDraftError(undefined);
      ws.setChooserOpen(true);
    },
    openDraftActions: () => ws.setDraftActionsOpen(true),
    closePhoneInspection: () => ws.request(() => ws.setPhoneInspection(undefined)),
    openNotes: ws.openNotes,
  };

  return {
    ...ws,
    ...inspectionMoves,
    ...refresh,
    ...choice,
    ...correction,
    ...moves,
    ...submit,
    ...saves,
    ...screens,
    settings,
    reportEditorContext,
    workspacePage,
  };
}
