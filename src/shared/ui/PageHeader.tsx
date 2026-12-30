import type { ReactNode } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';

type Props = {
  /** The page's title: a `PageTitle`. */
  children: ReactNode;
  /** The page's Back: a `BackButton`, or the logo on a page with no way back. Without either the header keeps its place empty. */
  back?: ReactNode;
  actions?: ReactNode;
  /** `draft` colours the header amber, to set an editing mode apart from the normal screen. */
  tone?: 'default' | 'draft';
  /** Gives the actions a row of their own under the title until the screen is this wide. */
  stackActions?: 'sm' | 'xl';
};

/** The bar at the top of a page: Back, the title and the page's actions, in one row on a phone. */
export function PageHeader({ children, back, actions, tone = 'default', stackActions }: Props) {
  const phoneLayout = usePhoneLayout();
  const surface =
    tone === 'draft'
      ? 'border-b border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950'
      : 'border-b border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900';
  if (phoneLayout)
    return (
      <header
        data-page-header
        data-editor-mode={tone === 'draft' ? 'correction' : undefined}
        className={`shrink-0 ${surface}`}
      >
        <div data-phone-top-row className="phone-top-row">
          {back || <div aria-hidden="true" className="w-[44px] shrink-0" />}
          {children}
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      </header>
    );

  const inlineActions = stackActions === 'xl' ? 'xl:flex xl:h-18 xl:gap-2 xl:pb-0' : 'sm:flex sm:h-18 sm:gap-2 sm:pb-0';
  const layout = stackActions
    ? `grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 px-2 pb-1 sm:px-4 ${inlineActions}`
    : 'flex h-18 items-center gap-2 px-2 sm:px-4';
  return (
    <header data-page-header className={`${layout} shrink-0 text-left ${surface}`}>
      {back || <div aria-hidden="true" className="h-11 w-11 shrink-0" />}
      {children}
      {actions && (
        <div
          className={`flex shrink-0 items-center gap-1 sm:gap-2 ${stackActions ? 'col-span-2 justify-end' : ''} ${stackActions === 'xl' ? 'min-w-0 flex-wrap' : ''}`}
        >
          {actions}
        </div>
      )}
    </header>
  );
}
