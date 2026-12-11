import { useId } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { GardenDocument } from '../gardens/gardenDocument';
import { draftActivityBed, orderDraftActivities, scopeLabel } from './draftActivityPlan';
import type { Suggestion } from './draftActivityPlan';

export function DraftActivityGroups<T extends { id: string }>({ items, activityFor, garden, base, initiallyOpenBed, render }: {
  items: T[]; activityFor: (item: T) => Suggestion; garden: GardenDocument; base: GardenDocument;
  initiallyOpenBed?: string | null;
  render: (item: T) => ReactNode;
}) {
  const { t, locale } = useI18n();
  const headingId = useId();
  const groups = new Map<string | null, T[]>(
    ['', null, ...garden.beds.map(bed => bed.id), ...base.beds.map(bed => bed.id)].map(id => [id, []]),
  );
  for (const item of items) {
    const id = draftActivityBed(activityFor(item));
    const group = groups.get(id) ?? [];
    group.push(item);
    groups.set(id, group);
  }
  return [...groups].map(([bedId, group], index) => {
    if (!group.length) return null;
    const name = bedId === null ? t('seedbed.title') : scopeLabel(garden, base, { bedId }, t);
    const id = `${headingId}-${index}`;
    return <details key={bedId === null ? 'seedbed' : `scope:${bedId}`} open={bedId === initiallyOpenBed}
      data-draft-activity-group aria-labelledby={id}
      className="group/activities overflow-hidden rounded-xl border border-stone-200 bg-stone-50 dark:border-stone-700 dark:bg-stone-900">
      <summary className="min-h-11 cursor-pointer list-none content-center bg-white px-3 py-2.5 hover:bg-stone-100 focus-visible:outline-2 focus-visible:-outline-offset-2 dark:bg-stone-800 dark:hover:bg-stone-700 sm:px-4 [&::-webkit-details-marker]:hidden">
        <h3 className="flex items-center gap-2 font-semibold">
          <span id={id} className="min-w-0 flex-1 wrap-anywhere">{name}</span>
          <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700 dark:bg-stone-900 dark:text-stone-200">
            {t(group.length === 1 ? 'timeline.groupActivityCountOne' : 'timeline.groupActivityCountMany', { count: group.length.toLocaleString(locale) })}
          </span>
          <span aria-hidden="true" className="text-stone-500 group-open/activities:rotate-90 dark:text-stone-300">▸</span>
        </h3>
      </summary>
      <ul className="space-y-3 border-t border-stone-200 p-2 dark:border-stone-700 sm:p-4">
        {orderDraftActivities(group, activityFor).map(item => <li key={item.id}>{render(item)}</li>)}
      </ul>
    </details>;
  });
}

export function focusDraftActivity(id: string) {
  const target = document.getElementById(id);
  const group = target?.closest<HTMLDetailsElement>('details[data-draft-activity-group]');
  if (group) group.open = true;
  target?.focus();
}
