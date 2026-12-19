import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { GardenSaveFeedback } from '@/features/gardens/components/GardenSaveFeedback';
import { useGardenEditor } from '@/features/layout-editor/garden/hooks/useGardenEditor';
import type { GardenEditorActions } from '@/features/layout-editor/garden/types/gardenEditorActions';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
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
  garden: SavedGarden;
  actions: GardenEditorActions;
};

export function GardenEditor({ session, active = true, garden, actions }: GardenEditorProps) {
  const editor = useGardenEditor({
    session,
    renderHeader: session.renderHeader,
    active,
    garden,
    actions,
  });
  const { layout, persistence, view, handlers, flags, shownSelection } = editor;
  const { status } = persistence;
  const feedback =
    status.state === 'error' ? (
      <GardenSaveFeedback
        status={status}
        onRetry={() => void persistence.retry()}
        onReload={editor.actions.onReload}
        onDiscardChanges={() => {
          persistence.discard();
          editor.actions.onDiscardChanges();
        }}
      />
    ) : null;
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
            garden={{ bedScope: editor.scopeBed, locked: editor.locked }}
            actions={{
              onReloadVersion: session.onReloadVersion,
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
