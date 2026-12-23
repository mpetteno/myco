import type { ComponentProps } from 'react';

import { mutedText } from './classNames';

type ListRowProps = Omit<ComponentProps<'button'>, 'children' | 'className'> & {
  /** What the row is: the first line. */
  title: string;
  /** A second, smaller line about it. */
  detail?: string;
  /** What sets this row apart from the others, beside its title, as on the garden that is open. */
  mark?: string;
};

/**
 * A row of a list that is pressed as a whole: a title and a line of detail in one button, which
 * are its name. `aria-current` marks the row of what is open now. The list and its items stay the
 * caller's.
 */
export function ListRow({ title, detail, mark, type = 'button', ...props }: ListRowProps) {
  return (
    <button
      {...props}
      type={type}
      className="min-h-14 w-full cursor-pointer rounded-lg border border-stone-300 p-3 text-left focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 aria-[current=true]:border-green-600 dark:border-stone-700"
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 font-medium break-words">{title}</span>
        {mark !== undefined && (
          <span className="shrink-0 text-sm font-medium text-green-700 dark:text-green-400">{mark}</span>
        )}
      </span>
      {detail !== undefined && <span className={`block text-xs ${mutedText}`}>{detail}</span>}
    </button>
  );
}
