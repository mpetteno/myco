/*
 * Puts the hooks of the garden workspace together: its state, the steps its actions are
 * made of, the actions and what each screen shows. It hands WorkspacePage.tsx what the
 * page draws itself, the values of its screens and the page the headers read, all built in
 * utils/workspaceScreens.ts.
 */

import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import type { PageScreen, ScreenValues } from '@/features/garden-workspace/types/workspaceScreens';
import type { WorkspaceProps, WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { headerPage, pageScreen, screenShown, screenValues } from '@/features/garden-workspace/utils/workspaceScreens';
import type { GardenSettingsOptions } from '@/features/layout-editor/garden/types/gardenSettings';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { dataError } from '@/shared/errors/dataError';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useToday } from '@/shared/hooks/useToday';
import type { EditorContext } from '@/shared/navigation/address';

import { useActionSubmit } from './useActionSubmit';
import type { ActionSubmit } from './useActionSubmit';
import { useActualStateMoves } from './useActualStateMoves';
import type { ActualStateMoves } from './useActualStateMoves';
import { useCorrectionFlow } from './useCorrectionFlow';
import type { CorrectionFlow } from './useCorrectionFlow';
import { useDraftChoice } from './useDraftChoice';
import type { DraftChoice } from './useDraftChoice';
import { useCorrection, useDraftList, useDraftSelection } from './useDraftState';
import { useDraftSubmits } from './useDraftSubmits';
import { useEditorReturn } from './useEditorReturn';
import { useRecordSubmits } from './useRecordSubmits';
import { useWorkspaceData } from './useWorkspaceData';
import { useWorkspaceModel } from './useWorkspaceModel';
import { useWorkspaceMoves } from './useWorkspaceMoves';
import type { WorkspaceMoves } from './useWorkspaceMoves';
import { useWorkspaceRefresh } from './useWorkspaceRefresh';
import type { WorkspaceRefresh } from './useWorkspaceRefresh';
import { useFullCalendar, useWorkspaceHistory, useWorkspaceRequests } from './useWorkspaceRequests';
import { useWorkspaceSaves } from './useWorkspaceSaves';
import type { WorkspaceSaves } from './useWorkspaceSaves';
import { useWorkspaceScreens } from './useWorkspaceScreens';
import type { WorkspaceScreens } from './useWorkspaceScreens';
import { useWorkspaceNotes } from './useWorkspaceState';
import { useWorkspaceSteps } from './useWorkspaceSteps';

/** The parts of the garden workspace, put together. */
export type WorkspaceParts = WorkspaceState &
  WorkspaceSteps &
  ActualStateMoves &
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
  };

/** What the garden workspace page draws. */
export type WorkspaceView = {
  /** What the page draws itself, around its screens. */
  readonly page: PageScreen;
  readonly screens: ScreenValues;
  /** The page the headers read, which the page hands to the screens that draw one. */
  readonly header: HeaderPage;
};

/** The workspace of one garden. */
export function useWorkspaceController(props: WorkspaceProps): WorkspaceView {
  const phoneLayout = usePhoneLayout();
  const userId = useSignedInUser().id;
  const navigation = useWorkspaceModel(props.garden.id, phoneLayout);
  const today = useToday();
  const data = useWorkspaceData(props.garden, today);
  const requests = useWorkspaceRequests();
  const state: WorkspaceState = {
    props,
    userId,
    ...useWorkspaceNotes(),
    ...navigation,
    ...data,
    today,
    ...useDraftList(props.garden.id, navigation.initialView?.draftId),
    ...useDraftSelection(),
    ...useCorrection(),
    ...requests,
    ...useFullCalendar(props, {
      phoneLayout,
      metadata: data.metadata,
      isAlive: requests.isAlive,
      send: navigation.send,
    }),
    ...useWorkspaceHistory(data.records),
  };
  // One value of the state and the steps: each hook below reads the parts its type names.
  const ws = { ...state, ...useWorkspaceSteps(state) };

  const actualStateMoves = useActualStateMoves(ws);
  const refresh = useWorkspaceRefresh(ws, actualStateMoves);
  const choice = useDraftChoice(ws, refresh);
  const correction = useCorrectionFlow(ws);
  const moves = useWorkspaceMoves(ws, { actualState: actualStateMoves, choice });
  const drafts = useDraftSubmits(ws, actualStateMoves);
  const records = useRecordSubmits(ws, actualStateMoves);
  const submit = useActionSubmit(ws, { drafts, records, choice, correction, refresh });
  const saves = useWorkspaceSaves(ws, actualStateMoves, refresh);
  const screens = useWorkspaceScreens(ws);
  const reportEditorContext = useEditorReturn(screens.editorUnderneath, props.shell.onEditorContextChange);

  const settings: GardenSettingsOptions = {
    garden: ws.metadata,
    onSaved: (value) => {
      ws.settingsSaved(value);
      props.shell.onSaved(value);
    },
    onDelete: async (value) => {
      if (ws.correctionRef.current && ws.correctionUnsaved()) throw dataError('timeline.discardHelp');
      await ws.flushDraft();
      await props.shell.onDeleteGarden(value);
    },
    onLeave: async (value) => {
      if (ws.correctionRef.current && ws.correctionUnsaved()) throw dataError('timeline.discardHelp');
      await ws.flushDraft();
      await props.shell.onLeaveGarden(value);
    },
    onReload: async () => {
      if (ws.correctionRef.current && ws.correctionUnsaved()) throw dataError('timeline.discardHelp');
      await ws.flushDraft();
      await props.shell.onReload();
    },
  };

  const parts: WorkspaceParts = {
    ...ws,
    ...actualStateMoves,
    ...refresh,
    ...choice,
    ...correction,
    ...moves,
    ...submit,
    ...saves,
    ...screens,
    settings,
    reportEditorContext,
  };
  const shown = screenShown(parts);
  return { page: pageScreen(parts, shown), screens: screenValues(parts, shown), header: headerPage(parts, shown) };
}
