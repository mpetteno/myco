import { useI18n } from '../../shared/i18n/I18nProvider';
import type { CameraCommand } from '../plan-camera/planCamera';
import { CanvasControl, CanvasNavigation } from '../plan-camera/CanvasNavigation';

type Props = { selected: boolean; resizing: boolean; panning: boolean; disabled: boolean;
  onCamera: (action: CameraCommand['action']) => void; onPan: () => void; onResize: () => void };

export function BedCanvasToolbar({ selected, resizing, panning, disabled, onCamera, onPan, onResize }: Props) {
  const { t } = useI18n();
  return <CanvasNavigation scope="Bed" selected={selected} panning={panning} disabled={disabled} onCamera={onCamera} onPan={onPan}
    actions={<CanvasControl icon={resizing ? 'done' : 'resize'} label={t(resizing ? 'editor.doneResizing' : 'editor.resizeArea')}
      pressed={resizing} disabled={disabled || !selected} onClick={onResize} />} />;
}
