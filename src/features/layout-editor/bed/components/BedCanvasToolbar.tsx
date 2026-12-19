import { CanvasControl } from '@/features/canvas/components/CanvasControl';
import { CanvasNavigation } from '@/features/canvas/components/CanvasNavigation';
import type { CanvasCamera } from '@/features/canvas/hooks/useCanvasCamera';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  camera: CanvasCamera;
  /** The selected area, which Focus centres on and Resize resizes. */
  focusId: string | undefined;
  /** Whether the selected area is resized and the bed settings are open. */
  state: { resizing: boolean; settingsOpen: boolean };
  /** disabled stops the camera and resizing; editDisabled stops every edit; canAdd lets an area be added. */
  access: { disabled: boolean; editDisabled: boolean; canAdd: boolean };
  actions: {
    onAdd: () => void;
    onSettings: () => void;
    onResize: () => void;
  };
};

/** The bed canvas's camera controls, with adding an area, resizing it, and the bed settings. */
export function BedCanvasToolbar({ camera, focusId, state, access, actions }: Props) {
  const { resizing, settingsOpen } = state;
  const { disabled, editDisabled, canAdd } = access;
  const { onAdd, onSettings, onResize } = actions;
  const { t } = useI18n();
  const settingsId = useScopedId('bed-tool-bed');
  const inspectorId = useScopedId('bed-inspector');
  return (
    <CanvasNavigation
      scope="Bed"
      camera={camera}
      focusId={focusId}
      disabled={disabled}
      actions={
        <>
          <CanvasControl icon="add" label={t('editor.addArea')} disabled={editDisabled || !canAdd} onClick={onAdd} />
          <CanvasControl
            icon={resizing ? 'done' : 'resize'}
            label={t(resizing ? 'editor.doneResizing' : 'editor.resizeArea')}
            pressed={resizing}
            disabled={disabled || editDisabled || !focusId}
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
