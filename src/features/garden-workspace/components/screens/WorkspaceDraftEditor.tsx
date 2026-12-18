import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import { DraftHistoryPanel } from '@/features/drafts/components/DraftHistoryPanel';
import { renderWorkspaceHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { DraftEditorScreen } from '@/features/garden-workspace/types/draftScreens';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';

type Props = DraftEditorScreen & { draft: GardenDraft };

/** The open draft in the layout editor, with its history and the advice on its plan. */
export function WorkspaceDraftEditor({ shown, data, commands, draft }: Props) {
  const session: GardenSession = {
    renderHeader: renderWorkspaceHeader,
    settings: commands.settings,
    bridge: commands.bridge,
    draftHistory: {
      render: (scope, onClose, onSelectArea) => (
        <DraftHistoryPanel
          onSelectArea={onSelectArea}
          scope={scope}
          layouts={data.layouts}
          today={data.today}
          onClose={onClose}
          work={data.work}
          seedbed={data.seedbed}
          refresh={{ refreshing: data.refreshing, onRefresh: commands.refreshWork }}
        />
      ),
    },
    busy: data.busy,
    historyRevision: data.historyRevision,
    save: commands.save,
    onSaveError: commands.onSaveError,
    bedToOpen: data.bedToOpen,
    phoneBedOrigin: data.phoneBedOrigin,
    onReturnToBedRecap: commands.returnToBedRecap,
    advice: {
      draftId: draft.id,
      title: draft.title,
      seedbedEvents: data.seedbed.items,
      reviewRevision: JSON.stringify(
        data.tasks
          .filter((task) => task.sourceDraftId === draft.id)
          .map((task) => [task.id, task.status, task.version]),
      ),
      onPlanActivity: commands.planActivity,
    },
  };
  return (
    <GardenEditor
      key={`${draft.id}:${data.editorRevision}`}
      garden={{ ...data.garden, ...draft.document, version: draft.version }}
      session={session}
      active={shown.editorActive}
      actions={commands.editorActions}
    />
  );
}
