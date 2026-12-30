import type { ReactNode } from 'react';

import { CareCount } from '@/features/calendar/components/CareCount';
import { Disclosure } from '@/shared/ui/Disclosure';

/** The card of an activity of the plan, green once its work is done. */
export function DraftActivityDisclosure({
  id,
  title,
  summary,
  care = 0,
  done = false,
  children,
}: {
  id?: string;
  title: string;
  summary?: string;
  /** How many cares are to do for what the card planted: said beside its summary, whatever its colour. */
  care?: number;
  /** The work of the card is all done. */
  done?: boolean;
  children: ReactNode;
}) {
  return (
    <Disclosure
      id={id}
      data-draft-activity-card
      done={done}
      className={done ? '' : 'bg-white dark:bg-stone-950'}
      title={<span className="wrap-anywhere">{title}</span>}
      description={
        care > 0 ? (
          <>
            {summary && `${summary} · `}
            <CareCount count={care} />
          </>
        ) : (
          summary
        )
      }
    >
      <div className="@container/activity-card space-y-3">{children}</div>
    </Disclosure>
  );
}
