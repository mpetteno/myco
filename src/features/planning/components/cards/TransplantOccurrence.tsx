import type { ReactNode } from 'react';

import { transplantSourceCounts } from '@/domain/activities/transplantPositions';
import type { TransplantDay, TransplantDayActions } from '@/features/planning/types/transplantDays';
import { dayStatusLabel } from '@/features/planning/utils/transplantDayStatus';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { detailCard } from '@/shared/ui/classNames';

type Props = {
  entry: TransplantDay;
  /** True while this scheduled transplant is being changed. */
  editing: boolean;
  commitDisabled: boolean;
  actions: Pick<TransplantDayActions, 'onEdit' | 'onRecord' | 'onUnplan'>;
  renderSowing?: (entry: TransplantDay, count: number) => ReactNode;
};

/** A scheduled, done or cancelled transplant of the chosen day, with its actions while it is scheduled. */
export function TransplantOccurrence({ entry, editing, commitDisabled, actions, renderSowing }: Props) {
  const { t } = useI18n();
  const open = entry.status === 'planned' && !editing;
  return (
    <div className={detailCard}>
      <p>
        {t(dayStatusLabel(entry.status))} ·{' '}
        {entry.completedCount !== undefined
          ? t('timeline.actualPositionCount', { count: entry.completedCount })
          : t('timeline.selectedPositionCount', { count: entry.batch.positions.length })}
      </p>
      <p>
        {t(
          'timeline.transplantSourceSplit',
          transplantSourceCounts(entry.batch, entry.completedCount, entry.completedSeedbedCount),
        )}
      </p>
      {open && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={commitDisabled}
            onClick={() => actions.onEdit(entry.id)}
          >
            {t('timeline.editTransplantDate')}
          </Button>
          <Button type="button" width="auto" disabled={commitDisabled} onClick={() => actions.onRecord(entry)}>
            {t('timeline.done')}
          </Button>
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={!actions.onUnplan}
            onClick={() => actions.onUnplan?.(entry.id)}
          >
            {t('timeline.unplanActivity')}
          </Button>
        </div>
      )}
      {open && entry.batch.seedbedCount > 0 && renderSowing?.(entry, entry.batch.seedbedCount)}
    </div>
  );
}
