import { GardenSaveFeedback } from '@/features/gardens/components/GardenSaveFeedback';
import { useGardenEditor } from '@/features/layout-editor/garden/hooks/useGardenEditor';
import type { GardenEditorInput } from '@/features/layout-editor/garden/types/gardenEditor';
import { CropColorIndexContext } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { EditorScreen } from '@/shared/ui/EditorScreen';

import { GardenBedEditor } from './GardenBedEditor';
import { GardenEditorCanvas } from './GardenEditorCanvas';
import { GardenEditorHeader } from './GardenEditorHeader';
import { GardenEditorSidebars } from './GardenEditorSidebars';
import { GardenMoreSheet } from './GardenMoreSheet';
import { GardenToolbar } from './GardenToolbar';

export function GardenEditor(input: GardenEditorInput) {
  const editor = useGardenEditor(input);
  const { persistence, view, send, viewActions, flags, shownSelection, draft, correction, sidebars } = editor;
  const { status } = persistence;
  const feedback =
    status.state === 'error' ? (
      <GardenSaveFeedback
        status={status}
        onRetry={() => void persistence.retry()}
        onReload={editor.screenCallbacks.onReload}
        onDiscardChanges={() => {
          persistence.discard();
          editor.screenCallbacks.onDiscardChanges();
        }}
      />
    ) : null;
  if (editor.editingBed)
    return (
      <CropColorIndexContext value={editor.cropColors}>
        <GardenBedEditor editor={editor} bed={editor.editingBed} feedback={feedback} />
      </CropColorIndexContext>
    );

  return (
    <CropColorIndexContext value={editor.cropColors}>
      <EditorScreen
        header={<GardenEditorHeader editor={editor} />}
        toolbar={
          <GardenToolbar
            workflow={{ primary: correction?.primaryAction, secondary: correction?.secondaryAction }}
            hasSelection={!!shownSelection}
            onOpen={viewActions.togglePanel}
            open={{
              history: view.historyOpen,
              summary: flags.summaryOpen,
              advice: flags.adviceOpen,
              settings: flags.settingsOpen,
            }}
            tools={{
              advice: !!draft?.advice,
              showMore: flags.showMore,
              onHistory: draft?.draftHistory ? viewActions.toggleHistory : undefined,
              onGardenSettings: editor.onGardenSettings,
              onEditSelection:
                editor.phoneLayout && shownSelection ? () => viewActions.editBed(shownSelection.id) : undefined,
            }}
            disabled={editor.host.busy || editor.settingsPending}
          />
        }
      >
        <div className="relative flex min-h-0 w-full flex-1 flex-col lg:flex-row">
          <GardenEditorCanvas editor={editor} feedback={feedback} />
          {/* What closes a panel asks about the changed forms in here. */}
          <div ref={sidebars} className="contents">
            <GardenEditorSidebars editor={editor} />
          </div>
        </div>
        {
          <GardenMoreSheet
            panel={view.panel}
            onClose={() => send({ type: 'panelClosed' })}
            selected={editor.selectedBed}
            clipboard={editor.clipboard}
            garden={{ correctionBedId: editor.correctionBedId, locked: editor.locked }}
            actions={{
              onReloadVersion: correction?.onReloadVersion,
              onEditBed: viewActions.editBed,
              onDelete: () => {
                if (view.selectedId) viewActions.removeBed(view.selectedId);
              },
            }}
          />
        }
      </EditorScreen>
    </CropColorIndexContext>
  );
}
