import type { ReactNode } from 'react';

import type { CanvasCamera } from '@/features/canvas/hooks/useCanvasCamera';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CanvasControl } from './CanvasControl';

type Props = {
  scope: 'Bed' | 'Garden';
  camera: CanvasCamera;
  /** What Focus centres on: the selected bed, area or composter; Focus is off without one. */
  focusId: string | undefined;
  composterSelected?: boolean;
  disabled: boolean;
  actions?: ReactNode;
};

/** The camera buttons beside a canvas (zoom, Fit, Focus, Pan), with the canvas's own tools below. */
export function CanvasNavigation({ scope, camera, focusId, composterSelected, disabled, actions }: Props) {
  const { handle, panning, togglePan } = camera;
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
        <CanvasControl icon="zoom-in" label={t('editor.zoomIn')} disabled={disabled} onClick={handle.zoomIn} />
        <CanvasControl icon="zoom-out" label={t('editor.zoomOut')} disabled={disabled} onClick={handle.zoomOut} />
        <CanvasControl icon="fit" label={fit} disabled={disabled} onClick={handle.fit} />
        <CanvasControl
          icon="focus"
          label={focus}
          disabled={disabled || !focusId}
          onClick={() => handle.focus(focusId)}
        />
        <CanvasControl
          icon="pan"
          label={t('editor.panView')}
          pressed={panning}
          disabled={disabled}
          onClick={togglePan}
        />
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
