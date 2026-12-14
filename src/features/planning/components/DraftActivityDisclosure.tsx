import type { ReactNode } from 'react';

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
    <details
      id={id}
      data-draft-activity-card
      className="group/activity rounded-xl border border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-950"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold wrap-anywhere">{title}</span>
          {summary && <span className="block text-xs text-stone-600 dark:text-stone-300">{summary}</span>}
        </span>
        <span aria-hidden="true" className="group-open/activity:rotate-90">
          ▸
        </span>
      </summary>
      <div className="@container/activity-card space-y-3 border-t border-stone-200 p-3 dark:border-stone-700">
        {children}
      </div>
    </details>
  );
}
