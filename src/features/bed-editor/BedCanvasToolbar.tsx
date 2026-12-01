import { useI18n } from '../../shared/i18n/I18nProvider';
import type { CameraCommand } from '../plan-camera/planCamera';
import { CanvasNavigation, canvasButtonStyle } from '../plan-camera/CanvasNavigation';

type Props = { selected: boolean; resizing: boolean; panning: boolean; disabled: boolean; navigationOnly?: boolean;
  onCamera: (action: CameraCommand['action']) => void; onPan: () => void; onResize: () => void; onEdit: () => void };

export function BedCanvasToolbar({ selected, resizing, panning, disabled, navigationOnly, onCamera, onPan, onResize, onEdit }: Props) {
  const { t } = useI18n();
  return <CanvasNavigation scope="Bed" selected={selected} panning={panning} disabled={disabled} onCamera={onCamera} onPan={onPan}
    actions={!navigationOnly && <>
      <button type="button" className={canvasButtonStyle} aria-pressed={resizing} disabled={disabled || !selected}
        onClick={onResize}>{t(resizing ? 'editor.doneResizing' : 'editor.resizeArea')}</button>
      <button type="button" className={`${canvasButtonStyle} lg:hidden`} disabled={disabled || !selected}
        onClick={onEdit}>{t('editor.editSelectedArea')}</button>
      <span className="hidden text-xs text-stone-500 sm:inline lg:hidden">{t(panning ? 'editor.panHelp' : 'editor.moveHelp')}</span>
    </>} />;
}
