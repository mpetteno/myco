import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/types/workspaceHeader';
import { GardenSaveFeedback } from '@/features/gardens/components/GardenSaveFeedback';
import { useGardenEditor } from '@/features/layout-editor/garden/hooks/useGardenEditor';
import type { GardenEditorActions } from '@/features/layout-editor/garden/types/gardenEditorActions';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
import type { AppUser } from '@/shared/account/appUser';
import { EditorScreen } from '@/shared/ui/EditorScreen';

import { GardenBedEditor } from './GardenBedEditor';
import { GardenEditorCanvas } from './GardenEditorCanvas';
import { GardenEditorHeader } from './GardenEditorHeader';
import { GardenEditorSidebars } from './GardenEditorSidebars';
import { GardenPanels } from './GardenPanels';
import { GardenToolbar } from './GardenToolbar';

export type GardenEditorProps = {
  session: GardenSession;
  active?: boolean;
  renderHeader?: EditorHeaderRenderer;
  user: AppUser;
  garden: SavedGarden;
  pickerOpen: boolean;
  actions: GardenEditorActions;
};

export function GardenEditor({
  session,
  renderHeader = session.renderHeader,
  active = true,
  user,
  garden,
  pickerOpen,
  actions,
}: GardenEditorProps) {
  const editor = useGardenEditor({ session, renderHeader, active, user, garden, pickerOpen, actions });
  const { layout, persistence, view, handlers, flags, shownSelection } = editor;
  const feedback = (
    <GardenSaveFeedback
      status={persistence.status}
      onRetry={persistence.beforeLeaving}
      onReload={editor.actions.onReload}
      onDiscardChanges={() => {
        persistence.discard();
        editor.actions.onDiscardChanges();
      }}
    />
  );
  if (editor.editingBed)
    return (
      <CropColorContext value={editor.cropColors}>
        <GardenBedEditor editor={editor} bed={editor.editingBed} feedback={feedback} />
      </CropColorContext>
    );

  return (
    <CropColorContext value={editor.cropColors}>
      <EditorScreen
        header={<GardenEditorHeader editor={editor} />}
        toolbar={
          <GardenToolbar
            workflow={{ primary: session.primaryAction, secondary: session.secondaryAction }}
            dimensions={layout.dimensions}
            hasSelection={!!shownSelection}
            onOpen={handlers.openPanel}
            open={{
              history: view.historyOpen,
              summary: flags.summaryOpen,
              advice: flags.adviceOpen,
              settings: flags.settingsOpen,
            }}
            tools={{
              advice: !!session.advice,
              showMore: flags.showMore,
              onHistory: session.draftHistory ? handlers.toggleHistory : undefined,
              onGardenSettings: editor.onGardenSettings,
              onEditSelection: editor.phone && shownSelection ? () => handlers.editBed(shownSelection.id) : undefined,
            }}
            disabled={session.busy || editor.settingsPending}
          />
        }
      >
        <div className="relative flex min-h-0 w-full flex-1 flex-col lg:flex-row">
          <GardenEditorCanvas editor={editor} feedback={feedback} />
          <GardenEditorSidebars editor={editor} />
        </div>
        {
          <GardenPanels
            panel={view.panel}
            onPanelChange={view.setPanel}
            layout={layout}
            selectedBedId={view.selectedBedId}
            clipboard={editor.clipboard}
            garden={{
              user: editor.user,
              gardenId: editor.garden.id,
              ownerId: editor.garden.ownerId,
              isolated: session.isolated,
              bedScope: editor.scopeBed,
              locked: editor.locked,
            }}
            actions={{
              onReloadVersion: session.onReloadVersion,
              onLocation: session.isolated
                ? undefined
                : () => {
                    view.setPanel(null);
                    editor.location.setOpen(true);
                  },
              onDeleteGarden:
                editor.actions.onDeleteGarden && !session.isolated ? editor.leave.deleteCurrentGarden : undefined,
              onReload: editor.actions.onReload,
              onEditBed: handlers.editBed,
              onDelete: () => {
                if (view.selectedBedId) handlers.removeBed(view.selectedBedId);
              },
            }}
          />
        }
      </EditorScreen>
    </CropColorContext>
  );
}
