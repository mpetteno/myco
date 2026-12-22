import type { GardenDraft } from '@/domain/activities/drafts';
import { DraftHistoryPanel } from '@/features/drafts/components/DraftHistoryPanel';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { DraftEditorScreen } from '@/features/garden-workspace/types/draftScreens';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';

type Props = DraftEditorScreen & { header: HeaderPage; draft: GardenDraft };

/** The open draft in the layout editor, with its history and the advice on its plan. */
export function WorkspaceDraftEditor({ shown, data, commands, header, draft }: Props) {
  const host: GardenEditorHost = {
    kind: 'draft',
    renderHeader: (context) => <WorkspacePageHeader page={header} context={context} />,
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
    recordsRevision: data.recordsRevision,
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
        data.activities
          .filter((activity) => activity.sourceDraftId === draft.id)
          .map((activity) => [activity.id, activity.status, activity.version]),
      ),
      onPlanActivity: commands.planActivity,
    },
  };
  return (
    <GardenEditor
      key={`${draft.id}:${data.editorRevision}`}
      garden={{ ...data.garden, ...draft.document, version: draft.version }}
      host={host}
      active={shown.editorActive}
      screenCallbacks={commands.editorActions}
    />
  );
}
