import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

type Props = {
  selected: boolean;
  resizing: boolean;
  panning: boolean;
  disabled: boolean;
  editDisabled: boolean;
  canAdd: boolean;
  settingsOpen: boolean;
  onAdd: () => void;
  onSettings: () => void;
  onCamera: (action: CameraCommand['action']) => void;
  onPan: () => void;
  onResize: () => void;
};

export function BedCanvasToolbar({
  selected,
  resizing,
  panning,
  disabled,
  editDisabled,
  canAdd,
  settingsOpen,
  onAdd,
  onSettings,
  onCamera,
  onPan,
  onResize,
}: Props) {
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
