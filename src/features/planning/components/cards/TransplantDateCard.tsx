import type { ReactNode } from 'react';

import { formatPlanningDay } from '@/domain/advice/activityTiming';
import { ActivityWindow } from '@/features/planning/components/timing/ActivityWindow';
import type {
  TransplantCalendar,
  TransplantDay,
  TransplantDayActions,
  TransplantPositions,
  TransplantSelection,
} from '@/features/planning/types/transplantDays';
import { daysByDate } from '@/features/planning/utils/transplantDays';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { TransplantBatchForm } from './TransplantBatchForm';
import { TransplantDayCalendar } from './TransplantDayCalendar';
import { TransplantOccurrence } from './TransplantOccurrence';

type Props = {
  calendar: TransplantCalendar;
  positions: TransplantPositions;
  selection: TransplantSelection;
  disabled: boolean;
  commitDisabled: boolean;
  actions: TransplantDayActions;
  renderSowing?: (entry: TransplantDay, count: number) => ReactNode;
};

/** A transplant card's calendar and the chosen day: its transplants and the positions of a new or changed one. */
export function TransplantDateCard({
  calendar,
  positions,
  selection,
  disabled,
  commitDisabled,
  actions,
  renderSowing,
}: Props) {
  const { t, locale } = useI18n();
  const { day, dates, timing } = calendar;
  const occurrences = (daysByDate(dates).get(day) ?? []).filter((entry) => entry.status !== 'draft');
  const activeScheduled = occurrences.find((entry) => entry.id === selection.editing?.id);
  const canDraft = !occurrences.some((entry) => entry.status === 'planned');
  return (
    <div className="space-y-3">
      {timing && <ActivityWindow timing={timing} details />}
      <TransplantDayCalendar calendar={calendar} disabled={disabled} />
      {!day && <p className="text-sm">{t('timeline.chooseTransplantDay')}</p>}
      {day && (
        <section aria-label={formatPlanningDay(locale, day)} className="space-y-3">
          <h5 className="font-semibold">{formatPlanningDay(locale, day)}</h5>
          {occurrences.map((entry) => (
            <TransplantOccurrence
              key={entry.id}
              entry={entry}
              editing={selection.editing?.id === entry.id}
              commitDisabled={commitDisabled}
              actions={actions}
              renderSowing={renderSowing}
            />
          ))}
          {(canDraft || activeScheduled) && (
            <TransplantBatchForm
              day={day}
              positions={positions}
              selection={selection}
              activeScheduled={activeScheduled}
              disabled={disabled}
              commitDisabled={commitDisabled}
              actions={actions}
              renderSowing={renderSowing}
            />
          )}
        </section>
      )}
    </div>
  );
}
