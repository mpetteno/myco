import type { ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'quiet';

type ButtonProps = ComponentProps<'button'> & {
  /** `quiet` has no outline and no fill: for an action beside a title or in a row of tools. */
  variant?: Variant;
  /** `full` fills the row it is in; `auto` is as wide as its text. */
  width?: 'full' | 'auto';
  /** The button's action is running: it cannot be pressed again, and shows `busyLabel` when it has one. */
  busy?: boolean;
  /** What the button says while busy, such as "Saving…". A screen reader hears it when the action starts. */
  busyLabel?: string;
};

// The box of a button: its size, its weight, where its focus outline sits and how it shows that it is pressed.
const box =
  'min-h-12 rounded-lg px-3 py-2 font-semibold focus-visible:outline-offset-2 aria-pressed:border-green-700 aria-pressed:bg-green-50 aria-pressed:text-green-950 dark:aria-pressed:border-green-400 dark:aria-pressed:bg-green-950 dark:aria-pressed:text-green-300';

// Everything one look has and another may not: a look is added here, not in the component.
const looks: Record<Variant, string> = {
  primary: `${box} bg-green-800 text-white hover:bg-green-900 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400`,
  secondary: `${box} border border-stone-300 bg-white text-stone-900 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800`,
  danger: `${box} bg-red-700 text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500`,
  quiet: `${box} text-stone-900 hover:bg-stone-100 dark:text-stone-100 dark:hover:bg-stone-800`,
};

export function Button({
  variant = 'primary',
  width = 'full',
  busy = false,
  busyLabel,
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <>
      {/*
       * Before the button, so the button stays the last child of a spaced column. A live
       * region without the status role: a page's status lines stay the only statuses in it.
       */}
      {busyLabel !== undefined && (
        <span aria-live="polite" className="sr-only">
          {busy ? busyLabel : ''}
        </span>
      )}
      <button
        {...props}
        disabled={disabled || busy}
        aria-busy={busy || undefined}
        className={`${width === 'full' ? 'w-full' : 'w-auto min-w-11 shrink-0'} cursor-pointer text-sm focus-visible:outline-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-50 ${looks[variant]} ${className}`}
      >
        {busy && busyLabel ? busyLabel : children}
      </button>
    </>
  );
}
