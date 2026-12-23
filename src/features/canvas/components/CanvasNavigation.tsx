import type { ReactNode } from 'react';

import type { CameraControls } from '@/features/canvas/hooks/useCameraControls';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CanvasControl } from './CanvasControl';

type Props = {
  scope: 'bed' | 'garden';
  camera: CameraControls;
  /** What Focus centres on: the selected bed, area or composter; Focus is off without one. */
  focusId: string | undefined;
  composterSelected?: boolean;
  disabled: boolean;
  actions?: ReactNode;
};

/**
 * The camera buttons beside a canvas (zoom, Fit, Focus, Pan), with the canvas's own tools below. On
 * a screen too low for them all, as a phone held sideways, they keep their size and scroll.
 */
export function CanvasNavigation({ scope, camera, focusId, composterSelected, disabled, actions }: Props) {
  const { handle, panning, togglePan } = camera;
  const { t } = useI18n();
  const garden = scope === 'garden';
  const fit = t(garden ? 'canvas.fitGarden' : 'canvas.fitBed');
  const focus = t(focusKey({ composterSelected, garden }));
  return (
    <div
      data-canvas-sidebar={scope}
      onScroll={(event) => {
        const column = event.currentTarget;
        column.style.setProperty('--scrolled', `${column.scrollTop}px`);
      }}
      className="flex min-h-0 shrink-0 flex-col overflow-x-hidden overflow-y-auto overscroll-contain border-r border-stone-200 bg-white p-1 dark:border-stone-800 dark:bg-stone-900"
    >
      {/* The margins centre the buttons, and give way before the first of them would be cut off. */}
      <nav
        aria-label={t(garden ? 'canvas.gardenView' : 'canvas.bedView')}
        className="mt-auto flex shrink-0 flex-col gap-0.5 last:mb-auto"
      >
        <CanvasControl icon="zoom-in" label={t('canvas.zoomIn')} disabled={disabled} onClick={handle.zoomIn} />
        <CanvasControl icon="zoom-out" label={t('canvas.zoomOut')} disabled={disabled} onClick={handle.zoomOut} />
        <CanvasControl icon="fit" label={fit} disabled={disabled} onClick={handle.fit} />
        <CanvasControl
          icon="focus"
          label={focus}
          disabled={disabled || !focusId}
          onClick={() => handle.focus(focusId)}
        />
        <CanvasControl
          icon="pan"
          label={t('canvas.panView')}
          pressed={panning}
          disabled={disabled}
          onClick={togglePan}
        />
      </nav>
      {actions && (
        <div className="mt-1 mb-auto flex shrink-0 flex-col border-t border-stone-200 pt-1 dark:border-stone-800">
          {actions}
        </div>
      )}
    </div>
  );
}

// What the focus button centres on: the chosen composter, else a bed in the garden or an area in a bed.
function focusKey({ composterSelected, garden }: { composterSelected?: boolean; garden: boolean }): TranslationKey {
  if (composterSelected) return 'composter.focus';
  return garden ? 'canvas.focusBed' : 'canvas.focusArea';
}
