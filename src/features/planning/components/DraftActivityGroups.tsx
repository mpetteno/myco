import { useId } from 'react';
import type { ReactNode } from 'react';

import { orderPlanActivities } from '@/domain/activities/activityOrder';
import type { PlanDocuments } from '@/domain/activities/activityOrder';
import { draftActivityBed, scopeLabel } from '@/domain/activities/activityProposals';
import type { ActivityProposal } from '@/domain/activities/activityProposals';
import type { PlanItemStatus } from '@/domain/activities/draftActivities';
import { CareCount } from '@/features/calendar/components/CareCount';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Chevron } from '@/shared/ui/Chevron';

import { BedActivityList } from './BedActivityList';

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

/** How the groups read an item: its activity, where it stands, and the crop it goes with. */
export type GroupReaders<T> = {
  readonly activityFor: (item: T) => ActivityProposal;
  readonly statusFor: (item: T) => PlanItemStatus;
  readonly cropFor: (item: T) => string | undefined;
  /** How many cares are to do for what an item planted; none where the list says no care. */
  readonly careFor?: (item: T) => number;
};

export function DraftActivityGroups<T extends { id: string }>({
  items,
  readers,
  documents,
  initiallyOpenBed,
  render,
  renderSteps,
  renderAbove,
}: {
  items: readonly T[];
  readers: GroupReaders<T>;
  /** The draft's garden and the garden it starts from; beds from both get a group. */
  documents: PlanDocuments;
  initiallyOpenBed?: string | null;
  /** Draws the card of an item, under `name` where the list gives it one in the place of its title. */
  render: (item: T, name?: string) => ReactNode;
  /** Draws around the card of a preparation what the list adds for its steps. */
  renderSteps?: (steps: readonly T[], card: ReactNode) => ReactNode;
  /** What a group shows above its list. */
  renderAbove?: (items: readonly T[]) => ReactNode;
}) {
  const { activityFor, statusFor, cropFor, careFor } = readers;
  const { t } = useI18n();
  const headingId = useId();
  const { garden, base } = documents;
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
  const care = new Map<string | null, number>();
  for (const item of items) {
    if (careFor) care.set(bedFor(item), (care.get(bedFor(item)) ?? 0) + careFor(item));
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
    const bedName = group.map((item) => activityFor(item).bedName).find(Boolean);
    const name = bedId === null ? t('seedbed.title') : scopeLabel(garden, base, { bedId, bedName }, t);
    const id = `${headingId}-${index}`;
    const { remaining, completed, total } = counts.get(bedId) ?? { remaining: 0, completed: 0, total: 0 };
    const allPlanned = total > 0 && remaining === 0;
    const allCompleted = allPlanned && completed === total;
    const plannedLabel = allCompleted ? 'planning.groupAllCompleted' : 'planning.groupAllPlanned';
    const styles = allPlanned ? groupStyles[allCompleted ? 'completed' : 'planned'] : groupStyles.neutral;
    const ordered = orderPlanActivities(
      group.filter((item) => !parentById.has(item.id)),
      activityFor,
      documents,
    ).flatMap((item) => [item, ...(companions.get(item.id) ?? [])]);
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
          <h2 className="flex items-center gap-2 font-semibold">
            <span id={id} className="min-w-min flex-1 wrap-break-word">
              {name}
            </span>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700 dark:bg-stone-900 dark:text-stone-200">
              {allPlanned ? t(plannedLabel) : t('planning.groupProgress', { remaining, total })}
            </span>
            <CareCount count={care.get(bedId) ?? 0} />
            <Chevron className="text-stone-500 group-open/activities:rotate-180 dark:text-stone-400" />
          </h2>
        </summary>
        <div className="border-t border-stone-200 dark:border-stone-700">
          {renderAbove?.(group)}
          <BedActivityList
            items={ordered}
            activityFor={activityFor}
            statusFor={statusFor}
            render={render}
            renderSteps={renderSteps}
          />
        </div>
      </details>
    );
  });
}
