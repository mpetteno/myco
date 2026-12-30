import type { ReactNode } from 'react';

import { transplantSourceCounts } from '@/domain/activities/transplantPositions';
import { usePlannerView } from '@/features/planning/hooks/plannerContext';
import type { TransplantDay, TransplantDayActions } from '@/features/planning/types/transplantDays';
import { statusLabels } from '@/features/planning/utils/statusLabels';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { detailCard } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

import { CompletedActions } from './CompletedActions';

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
  const activity = usePlannerView().relatedById.get(entry.id);
  const open = entry.status === 'planned' && !editing;
  return (
    <div className={detailCard}>
      <p>
        {t(statusLabels[entry.status])} ·{' '}
        {entry.completedCount !== undefined
          ? t('planning.actualPositionCount', { count: entry.completedCount })
          : t('planning.selectedPositionCount', { count: entry.batch.positions.length })}
      </p>
      <p>
        {t(
          'planning.transplantSourceSplit',
          transplantSourceCounts(entry.batch, entry.completedCount, entry.completedSeedbedCount),
        )}
      </p>
      {open && <Hint>{t('planning.scheduledHelp')}</Hint>}
      {open && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={commitDisabled}
            onClick={() => actions.onEdit(entry.id)}
          >
            {t('planning.editBatch')}
          </Button>
          <Button type="button" width="auto" disabled={commitDisabled} onClick={() => actions.onRecord(entry)}>
            {t('activity.recordDone')}
          </Button>
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={!actions.onUnplan}
            onClick={() => actions.onUnplan?.(entry.id)}
          >
            {t('planning.unplan')}
          </Button>
        </div>
      )}
      {entry.status === 'completed' && activity && <CompletedActions activity={activity} />}
      {open && entry.batch.seedbedCount > 0 && renderSowing?.(entry, entry.batch.seedbedCount)}
    </div>
  );
}
