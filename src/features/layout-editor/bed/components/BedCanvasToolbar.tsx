import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  /** Whether an area is selected and resized, the canvas pans, and the bed settings are open. */
  state: { selected: boolean; resizing: boolean; panning: boolean; settingsOpen: boolean };
  /** disabled stops the camera and resizing; editDisabled stops every edit; canAdd lets an area be added. */
  access: { disabled: boolean; editDisabled: boolean; canAdd: boolean };
  actions: {
    onAdd: () => void;
    onSettings: () => void;
    onCamera: (action: CameraCommand['action']) => void;
    onPan: () => void;
    onResize: () => void;
  };
};

/** The bed canvas's camera controls, with adding an area, resizing it, and the bed settings. */
export function BedCanvasToolbar({ state, access, actions }: Props) {
  const { selected, resizing, panning, settingsOpen } = state;
  const { disabled, editDisabled, canAdd } = access;
  const { onAdd, onSettings, onCamera, onPan, onResize } = actions;
  const { t } = useI18n();
  const settingsId = useScopedId('bed-tool-bed');
  const inspectorId = useScopedId('bed-inspector');
  return (
    <CanvasNavigation
      scope="Bed"
      selected={selected}
      panning={panning}
      disabled={disabled}
      onCamera={onCamera}
      onPan={onPan}
      actions={
        <>
          <CanvasControl icon="add" label={t('editor.addArea')} disabled={editDisabled || !canAdd} onClick={onAdd} />
          <CanvasControl
            icon={resizing ? 'done' : 'resize'}
            label={t(resizing ? 'editor.doneResizing' : 'editor.resizeArea')}
            pressed={resizing}
            disabled={disabled || editDisabled || !selected}
            onClick={onResize}
          />
          <CanvasControl
            id={settingsId}
            icon="settings"
            label={t('editor.settings')}
            pressed={settingsOpen}
            aria-expanded={settingsOpen}
            aria-controls={inspectorId}
            disabled={editDisabled}
            onClick={onSettings}
          />
        </>
      }
    />
  );
}
