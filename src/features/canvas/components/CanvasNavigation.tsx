import type { ReactNode } from 'react';

import type { CameraControls } from '@/features/canvas/hooks/useCameraControls';
import { useScrollRoom } from '@/features/canvas/hooks/useScrollRoom';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { EditorContext } from '@/shared/navigation/address';
import { Chevron } from '@/shared/ui/Chevron';

import { CanvasControl } from './CanvasControl';

type Props = {
  scope: EditorContext;
  camera: CameraControls;
  /** What Focus centres on: the selected bed, area or composter; Focus is off without one. */
  focusId: string | undefined;
  composterSelected?: boolean;
  disabled: boolean;
  actions?: ReactNode;
};

/**
 * The camera buttons beside a canvas (zoom, Fit, Focus, Pan), with the canvas's own tools below. On
 * a screen too low for them all, as a phone's, they keep their size and scroll, and an arrow at an
 * end of the column says that it goes on that way.
 */
export function CanvasNavigation({ scope, camera, focusId, composterSelected, disabled, actions }: Props) {
  const { handle, panning, togglePan } = camera;
  const { t } = useI18n();
  const { ref, room, scrolled } = useScrollRoom();
  const garden = scope === 'garden';
  const fit = t(garden ? 'canvas.fitGarden' : 'canvas.fitBed');
  const focus = t(focusKey({ composterSelected, garden }));
  return (
    <div
      ref={ref}
      data-canvas-sidebar={scope}
      onScroll={(event) => {
        const column = event.currentTarget;
        column.style.setProperty('--scrolled', `${column.scrollTop}px`);
        scrolled();
      }}
      className="flex min-h-0 shrink-0 flex-col overflow-x-hidden overflow-y-auto overscroll-contain border-r border-stone-200 bg-white p-1 dark:border-stone-800 dark:bg-stone-900"
    >
      <MoreSign shown={room.above} />
      {/* The margins centre the buttons, and give way before the first of them would be cut off. */}
      <nav
        aria-label={t(garden ? 'canvas.gardenView' : 'canvas.bedView')}
        className={`mt-auto flex shrink-0 flex-col gap-0.5 ${actions ? '' : 'mb-auto'}`}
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
      <MoreSign below shown={room.below} />
    </div>
  );
}

// An arrow that stays at an end of the column, over its padding, while more tools are that way. It is
// decoration: the keyboard and a screen reader reach every tool all the same, and a press goes to the
// tool under it.
function MoreSign({ below = false, shown }: { below?: boolean; shown: boolean }) {
  return (
    <span
      aria-hidden="true"
      hidden={!shown}
      className={`pointer-events-none sticky z-10 block h-0 shrink-0 ${below ? '-bottom-1' : '-top-1'}`}
    >
      <span
        className={`absolute inset-x-0 flex h-7 justify-center from-white from-45% to-transparent text-stone-700 dark:from-stone-900 dark:text-stone-200 ${
          below ? 'bottom-0 items-end bg-linear-to-t' : 'top-0 items-start bg-linear-to-b'
        }`}
      >
        <Chevron className={below ? '' : 'rotate-180'} />
      </span>
    </span>
  );
}

// What the focus button centres on: the chosen composter, else a bed in the garden or an area in a bed.
function focusKey({ composterSelected, garden }: { composterSelected?: boolean; garden: boolean }): TranslationKey {
  if (composterSelected) return 'composter.focus';
  return garden ? 'canvas.focusBed' : 'canvas.focusArea';
}
