import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';

import { GardenDesktopHeader } from './GardenDesktopHeader';
import { GardenLocationSheet } from './GardenLocationSheet';
import { GardenPhoneHeader } from './GardenPhoneHeader';

type Props = { editor: GardenEditorModel };

/** The garden editor's header: the screen's own, the phone header or the desktop one, and the location sheet. */
export function GardenEditorHeader({ editor }: Props) {
  return (
    <>
      <HeaderBar editor={editor} />
      {editor.location.open && <GardenLocationSheet editor={editor} />}
    </>
  );
}

function HeaderBar({ editor }: Props) {
  const { layout, leave, persistence, settingsPending, handlers } = editor;
  if (editor.renderHeader)
    return editor.renderHeader({
      disabled: settingsPending,
      actions: (
        <EditHistoryActions
          canUndo={layout.canUndo}
          canRedo={layout.canRedo}
          onUndo={handlers.undo}
          onRedo={handlers.redo}
          disabled={leave.leaving || settingsPending || !!persistence.status.conflict}
        />
      ),
    });
  if (!editor.phone) return <GardenDesktopHeader editor={editor} />;
  return <GardenPhoneHeader editor={editor} />;
}
