import type { ReactNode, Ref } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';

type Props = {
  title: string;
  /** A line under the title. A phone does not show it. */
  subtitle?: ReactNode;
  /** A short state after the subtitle, shown from a large screen up. A phone does not show it. */
  status?: ReactNode;
  /** A control placed right after the title. */
  control?: ReactNode;
  ref?: Ref<HTMLHeadingElement>;
  id?: string;
  /** The title element: an `h1` unless this says otherwise. */
  as?: 'h1' | 'h2';
};

/** The title of a page, placed inside a `PageHeader`: the heading, a control beside it and a line under it. */
export function PageTitle({ title, subtitle, status, control, ref, id, as: Heading = 'h1' }: Props) {
  const phoneLayout = usePhoneLayout();
  const heading = (
    <Heading
      ref={ref}
      id={id}
      tabIndex={-1}
      title={title}
      className={`min-w-0 truncate leading-6 font-semibold focus:outline-none ${phoneLayout ? 'text-lg' : 'text-base'} ${phoneLayout && !control ? 'flex-1' : ''}`}
    >
      {title}
    </Heading>
  );
  const titleRow = control ? (
    <div className={`flex min-w-0 items-center gap-2 ${phoneLayout ? 'flex-1' : ''}`}>
      {heading}
      {control}
    </div>
  ) : (
    heading
  );
  if (phoneLayout) return titleRow;
  return (
    <div className="min-w-0 flex-1">
      {titleRow}
      <div className="flex h-4 min-w-0 items-center gap-2 text-xs leading-4 text-stone-600 dark:text-stone-400">
        {subtitle && <div className="min-w-0 truncate">{subtitle}</div>}
        {status && <div className="hidden max-w-full shrink-0 truncate lg:block">{status}</div>}
      </div>
    </div>
  );
}
