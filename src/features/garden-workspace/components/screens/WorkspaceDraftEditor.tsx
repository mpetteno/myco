import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import { DraftHistoryPanel } from '@/features/drafts/components/DraftHistoryPanel';
import type { LayoutsRead } from '@/features/drafts/types/historyPanel';
import { renderWorkspaceHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';

type Props = { screen: WorkspaceScreen; draft: GardenDraft };

/** The open draft in the layout editor, with its history and the advice on its plan. */
export function WorkspaceDraftEditor({ screen, draft }: Props) {
  const { props, metadata, today, workLoaded, seedbedEvents, tasks } = screen;
  // The panel reads the recorded layouts while the editor it is drawn in shows.
  const layouts: LayoutsRead = {
    gardenId: metadata.id,
    shown: screen.draftVisible && !screen.chooserOpen && !screen.correction,
    markedAt: screen.recordsMarkedAt,
  };
  const session: GardenSession = {
    renderHeader: renderWorkspaceHeader,
    settings: screen.settings,
    bridge: screen.editor,
    draftHistory: {
      render: (scope, onClose, onSelectArea) => (
        <DraftHistoryPanel
          onSelectArea={onSelectArea}
          scope={scope}
          layouts={layouts}
          today={today}
          onClose={onClose}
          work={{ items: workLoaded ? screen.entries : undefined, error: screen.workError }}
          seedbed={{ items: seedbedEvents, error: screen.seedbedError }}
          refresh={{ refreshing: screen.refreshing, onRefresh: () => void screen.refresh('keepDay') }}
        />
      ),
    },
    busy: screen.busy,
    historyRevision: screen.historyRevision,
    save: screen.draftSave,
    onSaveError: screen.onSaveError,
    bedToOpen: screen.bedToOpen,
    phoneBedOrigin: screen.phoneBedEdit?.id,
    onReturnToBedRecap: screen.returnToPhoneRecap,
    advice: {
      draftId: draft.id,
      title: draft.title,
      seedbedEvents,
      reviewRevision: JSON.stringify(
        tasks.filter((task) => task.sourceDraftId === draft.id).map((task) => [task.id, task.status, task.version]),
      ),
      onPlanActivity: (key) => screen.beginDraft('plan', { activityFocus: key }),
    },
  };
  return (
    <GardenEditor
      key={`${draft.id}:${screen.editorRevision}`}
      garden={{ ...metadata, ...draft.document, version: draft.version }}
      session={session}
      active={screen.editorActive}
      pickerOpen={props.pickerOpen || screen.editorHidden}
      actions={{
        onSaved: screen.draftSaved,
        onReload: screen.reloadDraft,
        onDiscardChanges: props.onDiscardChanges,
        onEditorContextChange: screen.reportEditorContext,
      }}
    />
  );
}
