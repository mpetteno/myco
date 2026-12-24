import type { ReactNode } from 'react';

import { Disclosure } from '@/shared/ui/Disclosure';

export function DraftActivityDisclosure({
  id,
  title,
  summary,
  children,
}: {
  id?: string;
  title: string;
  summary?: string;
  children: ReactNode;
}) {
  return (
    <Disclosure
      id={id}
      data-draft-activity-card
      className="bg-white dark:bg-stone-950"
      title={<span className="wrap-anywhere">{title}</span>}
      description={summary}
    >
      <div className="@container/activity-card space-y-3">{children}</div>
    </Disclosure>
  );
}
