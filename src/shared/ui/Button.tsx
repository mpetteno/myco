import type { ComponentProps } from 'react';

const buttonVariants = ['primary', 'secondary', 'danger', 'quiet', 'link'] as const;

/** A look of the button. */
export type ButtonVariant = (typeof buttonVariants)[number];

type ButtonProps = ComponentProps<'button'> & {
  /**
   * `quiet` has no outline and no fill: for an action beside a title or in a row of tools.
   * `link` is underlined text in the colour of the text around it: for a way to another page
   * or section, and for a small action inside a form. With `aria-current="page"` it is the
   * open page: filled and bold, not underlined.
   */
  variant?: ButtonVariant;
  /** `full` fills the row it is in; `auto` is as wide as its text. A link is `auto` unless it says `full`. */
  width?: 'full' | 'auto';
  /**
   * Whether the panel this button opens is open. The button then says it is expanded and looks
   * pressed; it does not say pressed too, as a screen reader would read both.
   */
  open?: boolean;
  /** The button's action is running: it cannot be pressed again, and shows `busyLabel` when it has one. */
  busy?: boolean;
  /** What the button says while busy, such as "Saving…". A screen reader hears it when the action starts. */
  busyLabel?: string;
};

// The box of a button: its size, its weight, where its focus outline sits and how it shows that it is on: pressed,
// or with its panel open.
const box =
  'min-h-12 rounded-lg px-3 py-2 font-semibold focus-visible:outline-offset-2 data-active:border-green-700 data-active:bg-green-50 data-active:text-green-950 dark:data-active:border-green-400 dark:data-active:bg-green-950 dark:data-active:text-green-300';

// Everything one look has and another may not: a look is added here, not in the component.
const looks: Record<ButtonVariant, string> = {
  primary: `${box} bg-green-800 text-white hover:bg-green-900 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400`,
  secondary: `${box} border border-stone-300 bg-white text-stone-900 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800`,
  danger: `${box} bg-red-700 text-white hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-700`,
  quiet: `${box} text-stone-900 hover:bg-stone-100 dark:text-stone-100 dark:hover:bg-stone-800`,
  // The focus outline sits inside: links stand in lists that scroll, which would cut one drawn outside.
  link: 'min-h-11 rounded-lg px-2 text-start underline underline-offset-4 focus-visible:-outline-offset-2 aria-[current=page]:bg-stone-200 aria-[current=page]:font-semibold aria-[current=page]:no-underline dark:aria-[current=page]:bg-stone-800',
};

export function Button({
  variant = 'primary',
  width,
  busy = false,
  busyLabel,
  open,
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) {
  const full = width ? width === 'full' : variant !== 'link';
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
        aria-expanded={open}
        {...props}
        data-active={open || props['aria-pressed'] === true || undefined}
        disabled={disabled || busy}
        aria-busy={busy || undefined}
        className={`${full ? 'w-full' : 'w-auto min-w-11 shrink-0'} cursor-pointer text-sm focus-visible:outline-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-50 ${looks[variant]} ${className}`}
      >
        {busy && busyLabel ? busyLabel : children}
      </button>
    </>
  );
}
