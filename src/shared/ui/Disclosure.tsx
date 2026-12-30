import type { ComponentProps, ReactNode, Ref } from 'react';

import { Chevron } from './Chevron';
import { doneColours } from './classNames';

type Props = Omit<ComponentProps<'details'>, 'title'> & {
  title: ReactNode;
  /** A second, smaller line under the title. */
  description?: ReactNode;
  /** Leaves out the border and the padding, for a place that already has its own. */
  inline?: boolean;
  /** Colours it as work that is done; what it holds stays on the page's own ground. */
  done?: boolean;
  /** The line that opens and closes it, for a screen that gives it the focus. */
  summaryRef?: Ref<HTMLElement>;
};

export function Disclosure({
  title,
  description,
  inline,
  done,
  summaryRef,
  children,
  className = '',
  ...props
}: Props) {
  const box = `rounded-xl border ${done ? doneColours : 'border-stone-200 dark:border-stone-700'}`;
  return (
    <details {...props} className={`[&[open]>summary>svg]:rotate-180 ${inline ? '' : box} ${className}`}>
      <summary
        ref={summaryRef}
        className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-sm font-medium focus-visible:outline-2 focus-visible:outline-green-600 [&::-webkit-details-marker]:hidden ${done ? 'hover:bg-green-200 dark:hover:bg-green-800' : 'hover:bg-stone-50 dark:hover:bg-stone-800'} ${inline ? 'py-1' : 'px-3 py-2'}`}
      >
        <span className="min-w-0">
          <span className="block">{title}</span>
          {description && (
            <span
              className={`block text-xs font-normal ${done ? 'text-stone-700 dark:text-stone-300' : 'text-stone-600 dark:text-stone-400'}`}
            >
              {description}
            </span>
          )}
        </span>
        <Chevron className="text-stone-500 dark:text-stone-400" />
      </summary>
      {children && (
        <div
          className={
            inline
              ? 'pb-2'
              : `space-y-3 border-t border-stone-200 p-3 dark:border-stone-700 ${done ? 'rounded-b-xl bg-white dark:bg-stone-950' : ''}`
          }
        >
          {children}
        </div>
      )}
    </details>
  );
}
