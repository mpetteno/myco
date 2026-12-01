import type { ReactNode } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { CameraCommand } from './planCamera';

export const canvasButtonStyle = 'min-h-11 min-w-11 cursor-pointer rounded-lg px-2 text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:cursor-default disabled:opacity-35 aria-pressed:bg-green-50 aria-pressed:text-green-900 aria-pressed:ring-1 aria-pressed:ring-green-700 dark:hover:bg-stone-800 dark:aria-pressed:bg-green-950 dark:aria-pressed:text-green-200 dark:aria-pressed:ring-green-400';

type Props = {
  scope: 'Bed' | 'Garden';
  selected: boolean;
  panning: boolean;
  disabled: boolean;
  onCamera: (action: CameraCommand['action']) => void;
  onPan: () => void;
  actions?: ReactNode;
};

export function CanvasNavigation({ scope, selected, panning, disabled, onCamera, onPan, actions }: Props) {
  const { t } = useI18n();
  const garden = scope === 'Garden';
  const fit = t(garden ? 'editor.fitGarden' : 'editor.fitBed');
  const focus = t(garden ? 'editor.focusBed' : 'editor.focusArea');
  const style = `${canvasButtonStyle} max-sm:px-1 max-sm:text-xs max-sm:leading-tight`;
  return <div className={`shrink-0 border-t border-stone-200 bg-white px-2 dark:border-stone-800 dark:bg-stone-900 ${actions ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]' : ''}`}>
    <nav aria-label={t(garden ? 'editor.gardenView' : 'editor.bedView')} className="flex h-12 items-center justify-center gap-0.5 sm:gap-1 lg:col-start-2">
      <button type="button" className={style} aria-label={t('editor.zoomOut')} disabled={disabled} onClick={() => onCamera('zoom-out')}>−</button>
      <button type="button" className={style} aria-label={t('editor.zoomIn')} disabled={disabled} onClick={() => onCamera('zoom-in')}>+</button>
      <button type="button" className={style} aria-label={fit} title={fit} disabled={disabled} onClick={() => onCamera('fit')}>{t('editor.fitView')}</button>
      <button type="button" className={style} aria-label={focus} title={focus} disabled={disabled || !selected} onClick={() => onCamera('focus')}>{t('editor.focusView')}</button>
      <button type="button" className={style} aria-label={t('editor.panView')} aria-pressed={panning} disabled={disabled} onClick={onPan}>{t('editor.pan')}</button>
    </nav>
    {actions && <div className="flex min-h-12 flex-wrap items-center justify-center gap-2 border-t border-stone-100 lg:col-start-3 lg:row-start-1 lg:justify-end lg:border-t-0 dark:border-stone-800">
      {actions}
    </div>}
  </div>;
}
