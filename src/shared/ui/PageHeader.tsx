import type { ReactNode, Ref } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';

import { BackButton } from './BackButton';

/** The title element: an `h1` unless `as` says otherwise. */
export type PageHeading = { ref?: Ref<HTMLHeadingElement>; id?: string; as?: 'h1' | 'h2' };

/** How the header looks and whether it can be used. */
export type PageHeaderDisplay = {
  /** `draft` colours the header amber, to set an editing mode apart from the normal screen. */
  tone?: 'default' | 'draft';
  /** Gives the actions a row of their own under the title until the screen is this wide. */
  stackActions?: 'sm' | 'xl';
  inert?: boolean;
};

type Props = {
  title: string;
  /** A line under the title. A phone does not show it. */
  subtitle?: ReactNode;
  /** A short state after the subtitle. A phone does not show it. */
  status?: ReactNode;
  actions?: ReactNode;
  /** A control placed right after the title. */
  titleControl?: ReactNode;
  back?: { label: string; onClick: () => void; disabled?: boolean };
  heading?: PageHeading;
  display?: PageHeaderDisplay;
};

export function PageHeader({
  title,
  subtitle,
  status,
  actions,
  titleControl,
  back,
  heading: { ref: headingRef, id: headingId, as: Heading = 'h1' } = {},
  display: { tone = 'default', stackActions, inert } = {},
}: Props) {
  const phone = usePhoneLayout();
  const surface =
    tone === 'draft'
      ? 'border-b border-amber-300 bg-amber-50 dark:border-amber-900 dark:bg-amber-950'
      : 'border-b border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900';
  const heading = (
    <Heading
      ref={headingRef}
      id={headingId}
      tabIndex={-1}
      title={title}
      className={`min-w-0 truncate leading-6 font-semibold focus:outline-none ${phone ? 'text-lg' : 'text-base'} ${phone && !titleControl ? 'flex-1' : ''}`}
    >
      {title}
    </Heading>
  );
  const titleRow = titleControl ? (
    <div className={`flex min-w-0 items-center gap-2 ${phone ? 'flex-1' : ''}`}>
      {heading}
      {titleControl}
    </div>
  ) : (
    heading
  );
  if (phone)
    return (
      <header
        data-page-header
        data-editor-mode={tone === 'draft' ? 'correction' : undefined}
        inert={inert}
        className={`shrink-0 ${surface}`}
      >
        <div data-phone-top-row className="phone-top-row">
          {back ? <BackButton {...back} /> : <div aria-hidden="true" className="w-[44px] shrink-0" />}
          {titleRow}
          {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
      </header>
    );

  const inlineActions = stackActions === 'xl' ? 'xl:flex xl:h-18 xl:gap-2 xl:pb-0' : 'sm:flex sm:h-18 sm:gap-2 sm:pb-0';
  const layout = stackActions
    ? `grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2 px-2 pb-1 sm:px-4 ${inlineActions}`
    : 'flex h-18 items-center gap-2 px-2 sm:px-4';
  return (
    <header data-page-header inert={inert} className={`${layout} shrink-0 text-left ${surface}`}>
      {back ? <BackButton {...back} /> : <div aria-hidden="true" className="h-11 w-11 shrink-0" />}
      <div className="min-w-0 flex-1">
        {titleRow}
        <div className="flex h-4 min-w-0 items-center gap-2 text-xs leading-4 text-stone-600 dark:text-stone-400">
          {subtitle && (
            <div className={`min-w-0 truncate ${status && !stackActions ? 'hidden sm:block' : ''}`}>{subtitle}</div>
          )}
          {status && (
            <div
              className={stackActions ? 'hidden max-w-full shrink-0 truncate lg:block' : 'max-w-full shrink-0 truncate'}
            >
              {status}
            </div>
          )}
        </div>
      </div>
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
