import { draftGarden } from '@/domain/activities/drafts';
import type { GardenDraft } from '@/domain/activities/drafts';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { DraftEditorScreen } from '@/features/garden-workspace/types/draftScreens';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';

type Props = DraftEditorScreen & { header: HeaderPage; draft: GardenDraft };

/** The open draft in the layout editor. */
export function WorkspaceDraftEditor({ shown, data, commands, header, draft }: Props) {
  const host: GardenEditorHost = {
    kind: 'draft',
    renderHeader: (context) => <WorkspacePageHeader page={header} context={context} />,
    settings: commands.settings,
    bedNames: data.bedNames,
    bridge: commands.bridge,
    busy: data.busy,
    save: commands.save,
    onSaveError: commands.onSaveError,
    bedToOpen: data.bedToOpen,
    phoneBedOrigin: data.phoneBedOrigin,
    onReturnToBedRecap: commands.returnToBedRecap,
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
