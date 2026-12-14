import type { ReactNode } from 'react';

import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CanvasControl } from './CanvasControl';

type Props = {
  scope: 'Bed' | 'Garden';
  selected: boolean;
  composterSelected?: boolean;
  panning: boolean;
  disabled: boolean;
  onCamera: (action: CameraCommand['action']) => void;
  onPan: () => void;
  actions?: ReactNode;
};

export function CanvasNavigation({
  scope,
  selected,
  composterSelected,
  panning,
  disabled,
  onCamera,
  onPan,
  actions,
}: Props) {
  const { t } = useI18n();
  const garden = scope === 'Garden';
  const fit = t(garden ? 'editor.fitGarden' : 'editor.fitBed');
  const focus = t(focusKey({ composterSelected, garden }));
  return (
    <div
      data-canvas-sidebar={scope.toLowerCase()}
      className="flex min-h-0 shrink-0 flex-col justify-center border-r border-stone-200 bg-white p-1 dark:border-stone-800 dark:bg-stone-900"
    >
      <nav aria-label={t(garden ? 'editor.gardenView' : 'editor.bedView')} className="flex min-h-0 flex-col gap-0.5">
        <CanvasControl
          icon="zoom-in"
          label={t('editor.zoomIn')}
          disabled={disabled}
          onClick={() => onCamera('zoom-in')}
        />
        <CanvasControl
          icon="zoom-out"
          label={t('editor.zoomOut')}
          disabled={disabled}
          onClick={() => onCamera('zoom-out')}
        />
        <CanvasControl icon="fit" label={fit} disabled={disabled} onClick={() => onCamera('fit')} />
        <CanvasControl icon="focus" label={focus} disabled={disabled || !selected} onClick={() => onCamera('focus')} />
        <CanvasControl icon="pan" label={t('editor.panView')} pressed={panning} disabled={disabled} onClick={onPan} />
      </nav>
      {actions && (
        <div className="mt-1 flex min-h-0 flex-col border-t border-stone-200 pt-1 dark:border-stone-800">{actions}</div>
      )}
    </div>
  );
}

// What the focus button centres on: the chosen composter, else a bed in the garden or an area in a bed.
function focusKey({ composterSelected, garden }: { composterSelected?: boolean; garden: boolean }): TranslationKey {
  if (composterSelected) return 'composter.focus';
  return garden ? 'editor.focusBed' : 'editor.focusArea';
}
