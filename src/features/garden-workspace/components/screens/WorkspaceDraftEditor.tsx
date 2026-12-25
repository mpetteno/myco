import { draftGarden } from '@/domain/activities/drafts';
import type { GardenDraft } from '@/domain/activities/drafts';
import { DraftHistoryPanel } from '@/features/drafts/components/DraftHistoryPanel';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { DraftEditorScreen } from '@/features/garden-workspace/types/draftScreens';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import { historyRefresh } from '@/features/garden-workspace/utils/draftProps';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';

type Props = DraftEditorScreen & { header: HeaderPage; draft: GardenDraft };

/** The open draft in the layout editor, with its history and the advice on its plan. */
export function WorkspaceDraftEditor({ shown, data, commands, header, draft }: Props) {
  const refresh = historyRefresh(data, commands);
  const host: GardenEditorHost = {
    kind: 'draft',
    renderHeader: (context) => <WorkspacePageHeader page={header} context={context} />,
    settings: commands.settings,
    bedNames: data.bedNames,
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
          refresh={refresh}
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
      seedbedEvents: data.seedbedEvents,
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
      garden={draftGarden(draft, data.garden)}
      host={host}
      active={shown.editorActive}
      screenCallbacks={commands.editorActions}
    />
  );
}
