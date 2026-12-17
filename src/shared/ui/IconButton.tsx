import type { ComponentProps } from 'react';

type IconButtonProps = Omit<ComponentProps<'button'>, 'aria-label' | 'className' | 'title'> & {
  /** The button's name: what a screen reader says and what the tooltip shows. */
  label: string;
  /** Writes the label beside the icon: always, or `wide` from the `sm` width up. Without it the button is a 44 px square. */
  showLabel?: boolean | 'wide';
};

/** A button that shows an icon, given as its children. Its name is required, since the icon says nothing to a screen reader. */
export function IconButton({ label, showLabel = false, type = 'button', children, ...props }: IconButtonProps) {
  let shape = 'w-11 in-data-phone-top-row:h-[44px] in-data-phone-top-row:w-[44px]';
  if (showLabel === 'wide') shape = 'min-w-11 gap-1 px-2';
  else if (showLabel) shape = 'max-w-full gap-2 px-3';
  return (
    <button
      {...props}
      type={type}
      aria-label={label}
      title={label}
      className={`flex h-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-stone-800 ${shape}`}
    >
      {children}
      {showLabel && <span className={showLabel === 'wide' ? 'hidden sm:inline' : 'truncate'}>{label}</span>}
    </button>
  );
}
