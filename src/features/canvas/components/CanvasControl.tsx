import { useId, useState } from 'react';
import type { ComponentPropsWithoutRef } from 'react';

import { useTouchHold } from '@/features/canvas/hooks/useTouchHold';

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
  'add-activity': 'M12 21H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4M4 10h16M8 3v4m8-4v4m2 8v6m-3-3h6',
  'add-composter': 'M3 8h12m-10 0 1 11h6l1-11M7 8V5h4v3m6 5h5m-2.5-2.5v5',
  edit: 'm14 6 4 4M4 20l5-1L20 8l-4-4L5 15l-1 5Z',
  name: 'M4 12V5a1 1 0 0 1 1-1h7l8 8-8 8-8-8Zm4-4h.01',
  paste: 'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M9 3h6v4H9z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  settings: 'M4 6h5m4 0h7M4 12h10m4 0h2M4 18h2m4 0h10M9 4v4m9 2v4m-12 2v4',
  planting: 'M12 21v-9m0 4c0-5-3-8-8-8 0 5 3 8 8 8Zm0-3c0-5 3-8 8-8 0 5-3 8-8 8Z',
  'select-plants': 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5m-8-9 3 3 5-6',
  turns: 'M4 12a8 8 0 0 1 13.7-5.6L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.7 5.6L4 15.3M4 20v-4.7h4.7',
  mulch: 'm3 9 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5m-18 4 9 5 9-5',
  replant: 'M10 21v-8m0 3c0-4-2.5-6.5-7-6.5 0 4 2.5 6.5 7 6.5Zm0-3c0-4 2.5-6.5 7-6.5 0 4-2.5 6.5-7 6.5Zm8 2v6m-3-3h6',
  'clear-plants': 'M12 21v-9m0 4c0-5-3-8-8-8 0 5 3 8 8 8Zm0-3c0-5 3-8 8-8 0 5-3 8-8 8ZM4 21 20 3',
  'clear-mulch': 'm3 9 9-5 9 5-9 5-9-5Zm0 4 9 5 9-5m-18 4 9 5 9-5M4 22 20 2',
};

/**
 * A button of the column beside a canvas, with its name in a tooltip to its right: under a mouse,
 * with the keyboard's focus, or while a finger is held on it. One that is off for a `reason` says
 * it under its name there, and is described by it.
 */
export function CanvasControl({
  icon,
  label,
  pressed,
  open,
  reason,
  ...buttonProps
}: ComponentPropsWithoutRef<'button'> & {
  icon: keyof typeof icons;
  label: string;
  /** Whether what the control turns on is on. */
  pressed?: boolean;
  /** Whether the panel the control opens is open: it says expanded and looks pressed. */
  open?: boolean;
  /** Why the control is off, where a person cannot tell from the screen. */
  reason?: string;
}) {
  const reasonId = useId();
  // Where the tooltip goes on the screen, in the column as if it were not scrolled: the column would
  // cut off what leaves it, and says in `--scrolled` how far it is scrolled now.
  const [place, setPlace] = useState({ left: 0, topPx: 0 });
  const { held, handlers } = useTouchHold();
  const putTooltip = (control: HTMLElement) => {
    const { right, top, height } = control.getBoundingClientRect();
    const scrolledPx = control.closest('[data-canvas-sidebar]')?.scrollTop ?? 0;
    setPlace({ left: right, topPx: top + height / 2 + scrolledPx });
  };
  return (
    <div
      className="group h-11 shrink-0 select-none [-webkit-touch-callout:none]"
      data-held={held || undefined}
      {...handlers}
      onPointerEnter={(event) => putTooltip(event.currentTarget)}
      onFocus={(event) => putTooltip(event.currentTarget)}
    >
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        aria-expanded={open}
        data-active={open || pressed || undefined}
        aria-describedby={reason ? reasonId : undefined}
        {...buttonProps}
        className="peer flex h-full w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-stone-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 disabled:cursor-default disabled:opacity-35 data-active:bg-green-50 data-active:text-green-900 data-active:inset-ring-1 data-active:inset-ring-green-700 dark:hover:bg-stone-800 dark:data-active:bg-green-950 dark:data-active:text-green-200 dark:data-active:inset-ring-green-400"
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
        style={{ left: place.left, top: `calc(${place.topPx}px - var(--scrolled, 0px))` }}
        className="pointer-events-none invisible fixed z-20 ml-1 w-max max-w-48 -translate-y-1/2 rounded-md bg-stone-900 px-2.5 py-1.5 text-xs text-white shadow-md group-hover:visible group-data-held:visible peer-focus-visible:visible dark:bg-stone-100 dark:text-stone-900"
      >
        {label}
        {reason && (
          <span id={reasonId} className="mt-0.5 block font-normal opacity-80">
            {reason}
          </span>
        )}
      </span>
    </div>
  );
}
