import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';

type Props = { editor: GardenEditorModel };

/** The garden editor's header: the screen's own, with Undo and Redo among its actions. */
export function GardenEditorHeader({ editor }: Props) {
  const { layout, settingsPending, viewActions } = editor;
  return editor.host.renderHeader({
    disabled: settingsPending,
    actions: (
      <EditHistoryActions
        canUndo={layout.canUndo}
        canRedo={layout.canRedo}
        onUndo={viewActions.undo}
        onRedo={viewActions.redo}
        disabled={!editor.canEdit}
      />
    ),
  });
}
