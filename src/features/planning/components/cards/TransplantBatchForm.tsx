import type { ReactNode } from 'react';

import { homeGrownCount } from '@/domain/activities/transplantPositions';
import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CountField } from '@/features/planning/components/CountField';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import type {
  TransplantDay,
  TransplantDayActions,
  TransplantPositions,
  TransplantSelection,
} from '@/features/planning/types/transplantDays';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';

import { TransplantBatchButtons } from './TransplantBatchButtons';

type Props = {
  /** The chosen day; the picker and count start over for a new one. */
  day: string;
  positions: TransplantPositions;
  selection: TransplantSelection;
  /** The scheduled transplant of the day being changed, if any. */
  activeScheduled?: TransplantDay;
  disabled: boolean;
  commitDisabled: boolean;
  actions: TransplantDayActions;
  renderSowing?: (entry: TransplantDay, count: number) => ReactNode;
};

/** The positions, sources and notes of the day's draft or of the scheduled transplant being changed. */
export function TransplantBatchForm({
  day,
  positions,
  selection,
  activeScheduled,
  disabled,
  commitDisabled,
  actions,
  renderSowing,
}: Props) {
  const { t } = useI18n();
  const { layout, available, assigned, scheduled, planted, cropKey, defaultHomeGrown } = positions;
  const { activeDraft, editing, draftNotes } = selection;
  const batchKey = activeScheduled?.id ?? day;
  const batch =
    activeScheduled && editing
      ? editing.batch
      : (activeDraft?.batch ?? { cropKey, source: 'external', positions: [], seedbedCount: 0 });
  const homeGrown = homeGrownCount(batch);
  const availableSet = new Set(available);
  const valid = batch.positions.length > 0 && batch.positions.every((position) => availableSet.has(position));
  function updateBatch(chosen: readonly string[], count: number) {
    const next = {
      ...batch,
      positions: chosen,
      seedbedCount: count,
      source: count > 0 ? ('seedbed' as const) : ('external' as const),
    };
    if (activeScheduled) actions.onChangeEdit(activeScheduled.id, next);
    else actions.onDraft(next);
  }
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-3">
      <TransplantPositionPicker
        key={batchKey}
        layout={layout}
        selected={batch.positions}
        selectable={available}
        taken={{ assigned, scheduled, planted }}
        onChange={(chosen) =>
          updateBatch(
            chosen,
            defaultHomeGrown && homeGrown === batch.positions.length
              ? chosen.length
              : Math.min(homeGrown, chosen.length),
          )
        }
      />
      {batch.positions.length > 0 && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <CountField
              key={batchKey}
              label={t('timeline.plannedHomeGrown')}
              count={homeGrown}
              minimum={0}
              maximum={batch.positions.length}
              onCount={(count) => updateBatch(batch.positions, count)}
            />
            <p className="py-2 text-sm">
              {t('timeline.plannedPurchasedCount', { count: batch.positions.length - homeGrown })}
            </p>
          </div>
          {homeGrown > 0 && !activeScheduled && activeDraft && renderSowing?.(activeDraft, homeGrown)}
          {activeDraft && !activeScheduled && (
            <details>
              <summary className="min-h-11 cursor-pointer content-center text-sm">{t('timeline.notes')}</summary>
              <textarea
                className={plainInput}
                value={draftNotes ?? ''}
                maxLength={MAX_NOTES_LENGTH}
                aria-label={t('timeline.notes')}
                onChange={(event) => actions.onDraftNotes(event.target.value)}
              />
            </details>
          )}
        </>
      )}
      <TransplantBatchButtons
        activeScheduled={activeScheduled}
        activeDraft={activeDraft}
        disabled={!valid || commitDisabled}
        actions={actions}
      />
    </fieldset>
  );
}
