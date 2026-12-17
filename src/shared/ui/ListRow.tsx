import type { ComponentProps } from 'react';

import { mutedText } from './classNames';

type ListRowProps = Omit<ComponentProps<'button'>, 'children' | 'className'> & {
  /** What the row is: the first line. */
  title: string;
  /** A second, smaller line about it. */
  detail?: string;
};

/**
 * A row of a list that is pressed as a whole: a title and a line of detail in one button, which
 * are its name. `aria-pressed` marks the row that is chosen. The list and its items stay the
 * caller's.
 */
export function ListRow({ title, detail, type = 'button', ...props }: ListRowProps) {
  return (
    <button
      {...props}
      type={type}
      className="min-h-14 w-full cursor-pointer rounded-lg border border-stone-300 p-3 text-left focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 aria-pressed:border-green-600 dark:border-stone-700"
    >
      <span className="block font-medium break-words">{title}</span>
      {detail !== undefined && <span className={`block text-xs ${mutedText}`}>{detail}</span>}
    </button>
  );
}
