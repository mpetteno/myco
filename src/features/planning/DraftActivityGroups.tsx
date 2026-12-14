import { useId } from 'react';
import type { ReactNode } from 'react';

import { draftActivityBed, orderDraftActivities, scopeLabel } from '@/domain/activities/draftActivityPlan';
import type { Suggestion } from '@/domain/activities/draftActivityPlan';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { useI18n } from '@/shared/i18n/I18nProvider';

const groupStyles = {
  completed: {
    border: 'border-green-300 dark:border-green-800',
    summary: 'bg-green-50 hover:bg-green-100 dark:bg-green-950 dark:hover:bg-green-900',
  },
  planned: {
    border: 'border-amber-300 dark:border-amber-700',
    summary: 'bg-amber-50 hover:bg-amber-100 dark:bg-amber-900 dark:hover:bg-amber-800',
  },
  neutral: {
    border: 'border-stone-200 dark:border-stone-700',
    summary: 'bg-white hover:bg-stone-100 dark:bg-stone-800 dark:hover:bg-stone-700',
  },
};

export function DraftActivityGroups<T extends { id: string }>({
  items,
  activityFor,
  garden,
  base,
  initiallyOpenBed,
  countItems = items,
  statusFor,
  cropFor,
  render,
}: {
  items: readonly T[];
  activityFor: (item: T) => Suggestion;
  garden: GardenDocument;
  base: GardenDocument;
  countItems?: readonly T[];
  statusFor: (item: T) => 'remaining' | 'scheduled' | 'completed' | 'cancelled';
  initiallyOpenBed?: string | null;
  cropFor: (item: T) => string | undefined;
  render: (item: T) => ReactNode;
}) {
  const { t, locale } = useI18n();
  const headingId = useId();
  const groups = new Map<string | null, T[]>(
    ['', null, ...garden.beds.map((bed) => bed.id), ...base.beds.map((bed) => bed.id)].map((id) => [id, []]),
  );
  const transplantByCrop = new Map<string, T>();
  const companions = new Map<string, T[]>();
  const parentById = new Map<string, T>();
  const bedOrder = new Map([...groups.keys()].map((id, index) => [id, index]));
  const orderOf = (item: T) => bedOrder.get(draftActivityBed(activityFor(item))) ?? bedOrder.size;
  for (const item of items) {
    const crop = cropFor(item);
    if (!crop || activityFor(item).type !== 'transplant') continue;
    const parent = transplantByCrop.get(crop);
    if (!parent || orderOf(item) < orderOf(parent)) transplantByCrop.set(crop, item);
  }
  for (const item of items) {
    const crop = cropFor(item);
    const parent = activityFor(item).type === 'seedbed_sowing' && crop ? transplantByCrop.get(crop) : undefined;
    if (!parent) continue;
    parentById.set(item.id, parent);
    companions.set(parent.id, [...(companions.get(parent.id) ?? []), item]);
  }
  const bedFor = (item: T) => draftActivityBed(activityFor(parentById.get(item.id) ?? item));
  const counts = new Map<string | null, { remaining: number; completed: number; total: number }>();
  for (const item of countItems) {
    const status = statusFor(item);
    if (status === 'cancelled') continue;
    const bed = bedFor(item);
    const count = counts.get(bed) ?? { remaining: 0, completed: 0, total: 0 };
    count.total++;
    if (status === 'remaining') count.remaining++;
    if (status === 'completed') count.completed++;
    counts.set(bed, count);
  }
  for (const item of items) {
    const id = bedFor(item);
    const group = groups.get(id) ?? [];
    group.push(item);
    groups.set(id, group);
  }
  return [...groups].map(([bedId, group], index) => {
    if (!group.length) return null;
    const name = bedId === null ? t('seedbed.title') : scopeLabel(garden, base, { bedId }, t);
    const id = `${headingId}-${index}`;
    const { remaining, completed, total } = counts.get(bedId) ?? { remaining: 0, completed: 0, total: 0 };
    const allPlanned = total > 0 && remaining === 0;
    const allCompleted = allPlanned && completed === total;
    const plannedLabel = allCompleted ? 'timeline.groupAllCompleted' : 'timeline.groupAllPlanned';
    const styles = bedId && allPlanned ? groupStyles[allCompleted ? 'completed' : 'planned'] : groupStyles.neutral;
    return (
      <details
        key={bedId === null ? 'seedbed' : `scope:${bedId}`}
        open={bedId === initiallyOpenBed}
        data-draft-activity-group
        aria-labelledby={id}
        className={`group/activities overflow-hidden rounded-xl border bg-stone-50 dark:bg-stone-900 ${styles.border}`}
      >
        <summary
          className={`min-h-11 cursor-pointer list-none content-center px-3 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:px-4 [&::-webkit-details-marker]:hidden ${styles.summary}`}
        >
          <h3 className="flex items-center gap-2 font-semibold">
            <span id={id} className="min-w-0 flex-1 wrap-anywhere">
              {name}
            </span>
            <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700 dark:bg-stone-900 dark:text-stone-200">
              {allPlanned
                ? t(plannedLabel)
                : t('timeline.groupActivityProgress', {
                    remaining: remaining.toLocaleString(locale),
                    total: total.toLocaleString(locale),
                  })}
            </span>
            <span aria-hidden="true" className="text-stone-500 group-open/activities:rotate-90 dark:text-stone-300">
              ▸
            </span>
          </h3>
        </summary>
        <ul className="space-y-3 border-t border-stone-200 p-2 sm:p-4 dark:border-stone-700">
          {orderDraftActivities(
            group.filter((item) => !parentById.has(item.id)),
            activityFor,
          )
            .flatMap((item) => [item, ...(companions.get(item.id) ?? [])])
            .map((item) => (
              <li key={item.id}>{render(item)}</li>
            ))}
        </ul>
      </details>
    );
  });
}

export function focusDraftActivity(id: string): void {
  const target = document.getElementById(id);
  const group = target?.closest<HTMLDetailsElement>('details[data-draft-activity-group]');
  if (group) group.open = true;
  const card = target?.closest<HTMLDetailsElement>('details[data-draft-activity-card]');
  if (card) card.open = true;
  (target === card ? card?.querySelector<HTMLElement>(':scope > summary') : target)?.focus();
}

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
