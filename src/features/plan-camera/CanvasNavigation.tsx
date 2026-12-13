import type { ComponentPropsWithoutRef, ReactNode } from 'react';

import { useI18n } from '../../shared/i18n/I18nProvider';
import type { CameraCommand } from './planCamera';

const icons = {
  'zoom-out': 'M5 12h14',
  'zoom-in': 'M5 12h14M12 5v14',
  fit: 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4',
  focus: 'M12 2v4m0 12v4M2 12h4m12 0h4m-4 0a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  pan: 'M8 14V7a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6h-1c-2 0-3.5-1-4.5-2.5L5 14a1.5 1.5 0 0 1 2-2l1 2Z',
  resize: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5m0-11-6 6',
  done: 'm5 12 4 4L19 6',
  add: 'M12 5v14M5 12h14',
  'add-note': 'M13 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10l4 4v5M8 8h6m-6 4h5m5 3v6m-3-3h6',
  'add-composter': 'M3 8h12m-10 0 1 11h6l1-11M7 8V5h4v3m6 5h5m-2.5-2.5v5',
  edit: 'm14 6 4 4M4 20l5-1L20 8l-4-4L5 15l-1 5Z',
  paste: 'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  settings: 'M4 6h5m4 0h7M4 12h10m4 0h2M4 18h2m4 0h10M9 4v4m9 2v4m-12 2v4',
  planting: 'M12 21v-9m0 4c0-5-3-8-8-8 0 5 3 8 8 8Zm0-3c0-5 3-8 8-8 0 5-3 8-8 8Z',
  'select-plants': 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5m-8-9 3 3 5-6',
  mulch: 'm3 9 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5m-18 4 9 5 9-5',
};

export function CanvasControl({
  icon,
  label,
  pressed,
  ...buttonProps
}: ComponentPropsWithoutRef<'button'> & {
  icon: keyof typeof icons;
  label: string;
  pressed?: boolean;
}) {
  return (
    <div className="group relative h-11 min-h-0">
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        {...buttonProps}
        className="peer flex h-full w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-stone-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 disabled:cursor-default disabled:opacity-35 aria-pressed:bg-green-50 aria-pressed:text-green-900 aria-pressed:inset-ring-1 aria-pressed:inset-ring-green-700 dark:hover:bg-stone-800 dark:aria-pressed:bg-green-950 dark:aria-pressed:text-green-200 dark:aria-pressed:inset-ring-green-400"
      >
        <svg
          aria-hidden="true"
          className="max-h-full"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d={icons[icon]} />
        </svg>
      </button>
      <span
        aria-hidden="true"
        className="pointer-events-none invisible absolute top-1/2 left-full z-20 ml-1 w-max max-w-48 -translate-y-1/2 rounded-md bg-stone-900 px-2.5 py-1.5 text-xs text-white shadow-md group-hover:visible peer-focus-visible:visible dark:bg-stone-100 dark:text-stone-900"
      >
        {label}
      </span>
    </div>
  );
}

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
  const focus = t(composterSelected ? 'composter.focus' : garden ? 'editor.focusBed' : 'editor.focusArea');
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
