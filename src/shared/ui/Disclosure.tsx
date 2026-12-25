import type { ComponentProps, ReactNode, Ref } from 'react';

import { Chevron } from './Chevron';

type Props = Omit<ComponentProps<'details'>, 'title'> & {
  title: ReactNode;
  /** A second, smaller line under the title. */
  description?: ReactNode;
  /** Leaves out the border and the padding, for a place that already has its own. */
  inline?: boolean;
  /** The line that opens and closes it, for a screen that gives it the focus. */
  summaryRef?: Ref<HTMLElement>;
};

export function Disclosure({ title, description, inline, summaryRef, children, className = '', ...props }: Props) {
  return (
    <details
      {...props}
      className={`[&[open]>summary>svg]:rotate-180 ${inline ? '' : 'rounded-xl border border-stone-200 dark:border-stone-700'} ${className}`}
    >
      <summary
        ref={summaryRef}
        className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-lg text-sm font-medium hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-green-600 dark:hover:bg-stone-800 [&::-webkit-details-marker]:hidden ${inline ? 'py-1' : 'px-3 py-2'}`}
      >
        <span className="min-w-0">
          <span className="block">{title}</span>
          {description && (
            <span className="block text-xs font-normal text-stone-600 dark:text-stone-400">{description}</span>
          )}
        </span>
        <Chevron className="text-stone-500 dark:text-stone-400" />
      </summary>
      {children && (
        <div className={inline ? 'pb-2' : 'space-y-3 border-t border-stone-200 p-3 dark:border-stone-700'}>
          {children}
        </div>
      )}
    </details>
  );
}
