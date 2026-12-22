import { GardenSaveFeedback } from '@/features/gardens/components/GardenSaveFeedback';
import { useGardenEditor } from '@/features/layout-editor/garden/hooks/useGardenEditor';
import type { GardenEditorInput } from '@/features/layout-editor/garden/types/gardenEditor';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { EditorScreen } from '@/shared/ui/EditorScreen';

import { GardenBedEditor } from './GardenBedEditor';
import { GardenEditorCanvas } from './GardenEditorCanvas';
import { GardenEditorHeader } from './GardenEditorHeader';
import { GardenEditorSidebars } from './GardenEditorSidebars';
import { GardenPanels } from './GardenPanels';
import { GardenToolbar } from './GardenToolbar';

export function GardenEditor(input: GardenEditorInput) {
  const editor = useGardenEditor(input);
  const { persistence, view, send, handlers, flags, shownSelection, draft, correction } = editor;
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
            workflow={{ primary: correction?.primaryAction, secondary: correction?.secondaryAction }}
            hasSelection={!!shownSelection}
            onOpen={(panel) => send({ type: 'panelToggled', panel })}
            open={{
              history: view.historyOpen,
              summary: flags.summaryOpen,
              advice: flags.adviceOpen,
              settings: flags.settingsOpen,
            }}
            tools={{
              advice: !!draft?.advice,
              showMore: flags.showMore,
              onHistory: draft?.draftHistory ? () => send({ type: 'historyToggled' }) : undefined,
              onGardenSettings: editor.onGardenSettings,
              onEditSelection:
                editor.phoneLayout && shownSelection ? () => handlers.editBed(shownSelection.id) : undefined,
            }}
            disabled={editor.session.busy || editor.settingsPending}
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
            onClose={() => send({ type: 'panelClosed' })}
            selected={editor.selectedBed}
            clipboard={editor.clipboard}
            garden={{ bedScope: editor.scopeBed, locked: editor.locked }}
            actions={{
              onReloadVersion: correction?.onReloadVersion,
              onEditBed: handlers.editBed,
              onDelete: () => {
                if (view.selectedId) handlers.removeBed(view.selectedId);
              },
            }}
          />
        }
      </EditorScreen>
    </CropColorContext>
  );
}
