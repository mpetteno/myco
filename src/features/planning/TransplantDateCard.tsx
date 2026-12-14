import { useState } from 'react';
import type { ReactNode } from 'react';

import type { TransplantArea, TransplantBatch } from '@/domain/activities/transplantPositions';
import { homeGrownCount, transplantSourceCounts } from '@/domain/activities/transplantPositions';
import { formatPlanningDay, isRecommendedDay } from '@/domain/advice/activityTiming';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { monthOf } from '@/domain/calendar/days';
import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { WorkMonthGrid } from '@/features/calendar/WorkMonthGrid';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { ActivityWindow } from './ActivityTimingAdvice';
import { TransplantPositionPicker } from './TransplantPositionPicker';

export type TransplantDay = {
  id: string;
  date: string;
  status: 'draft' | 'planned' | 'completed' | 'cancelled';
  batch: TransplantBatch;
  completedCount?: number;
  completedSeedbedCount?: number;
};

type Props = {
  today: string;
  day: string;
  onDay: (day: string) => void;
  dates: TransplantDay[];
  timing?: ActivityTiming;
  layout: TransplantArea;
  available: string[];
  assigned: string[];
  scheduled: string[];
  planted: string[];
  activeDraft?: TransplantDay;
  editing?: { id: string; batch: TransplantBatch };
  defaultHomeGrown: boolean;
  disabled: boolean;
  commitDisabled: boolean;
  onDraft: (batch: TransplantBatch) => void;
  onDraftNotes: (notes: string) => void;
  draftNotes?: string;
  onEdit: (id: string) => void;
  onCancelEdit: (id: string) => void;
  onChangeEdit: (id: string, batch: TransplantBatch) => void;
  onSave: (id: string) => void;
  onSchedule: (id: string) => void;
  onRecord: (entry: TransplantDay) => void;
  onUnplan: (id: string) => void;
  onClear: (id: string) => void;
  sowingControls?: (entry: TransplantDay, count: number) => ReactNode;
  cropKey: string;
};

const field =
  'block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900';

function HomeGrownCountField({
  count,
  maximum,
  onCount,
}: {
  count: number;
  maximum: number;
  onCount: (count: number) => void;
}) {
  const { t } = useI18n();
  const [blank, setBlank] = useState(false);
  return (
    <label className="block text-sm">
      {t('timeline.plannedHomeGrown')}
      <input
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        max={maximum}
        className={field}
        value={blank && count === 0 ? '' : count}
        onBlur={() => setBlank(false)}
        onChange={(event) => {
          const text = event.target.value;
          const value = Number(text);
          if (Number.isSafeInteger(value) && value >= 0 && value <= maximum) {
            setBlank(text === '');
            if (value !== count) onCount(value);
          }
        }}
      />
    </label>
  );
}

function dayStatus(status: TransplantDay['status']) {
  switch (status) {
    case 'planned':
      return 'timeline.activityScheduled';
    case 'completed':
      return 'timeline.completed';
    case 'cancelled':
      return 'timeline.cancelled';
    default:
      return 'timeline.calendarDraftSelection';
  }
}

export function TransplantDateCard({
  today,
  day,
  onDay,
  dates,
  timing,
  layout,
  available,
  assigned,
  scheduled,
  planted,
  activeDraft,
  editing,
  defaultHomeGrown,
  disabled,
  commitDisabled,
  onDraft,
  onDraftNotes,
  draftNotes,
  onEdit,
  onCancelEdit,
  onChangeEdit,
  onSave,
  onSchedule,
  onRecord,
  onUnplan,
  onClear,
  sowingControls,
  cropKey,
}: Props) {
  const { t, locale } = useI18n();
  const [shown, showMonth] = useState<{ day: string; month: string }>();
  const month = shown?.day === day ? shown.month : monthOf(day || timing?.suggestedDay || today);
  const markerByDate = new Map<string, TransplantDay[]>();
  for (const entry of dates) {
    if (!entry.date) continue;
    const entries = markerByDate.get(entry.date) ?? [];
    entries.push(entry);
    markerByDate.set(entry.date, entries);
  }
  const occurrences = (markerByDate.get(day) ?? []).filter((entry) => entry.status !== 'draft');
  const activeScheduled = occurrences.find((entry) => entry.id === editing?.id);
  const canDraft = !occurrences.some((entry) => entry.status === 'planned');
  const batchKey = activeScheduled?.id ?? day;
  const batch =
    activeScheduled && editing
      ? editing.batch
      : (activeDraft?.batch ?? { cropKey, source: 'external', positions: [], seedbedCount: 0 });
  const homeGrown = homeGrownCount(batch);
  const availableSet = new Set(available);
  const valid = batch.positions.length > 0 && batch.positions.every((position) => availableSet.has(position));
  function updateBatch(positions: string[], count: number) {
    const next = {
      ...batch,
      positions,
      seedbedCount: count,
      source: count > 0 ? ('seedbed' as const) : ('external' as const),
    };
    if (activeScheduled) onChangeEdit(activeScheduled.id, next);
    else onDraft(next);
  }
  return (
    <div className="space-y-3">
      {timing && <ActivityWindow timing={timing} details />}
      <WorkMonthGrid
        month={month}
        day={day}
        entries={[]}
        onMonth={(month) => showMonth({ day, month })}
        onToday={() => {
          showMonth({ day: today, month: monthOf(today) });
          onDay(today);
        }}
        onDay={onDay}
        disabled={disabled}
        compact
        decorateDay={(date) => {
          const batches = markerByDate.get(date) ?? [];
          const tone = timing && isRecommendedDay(timing, date) ? ('recommended' as const) : undefined;
          return {
            tone,
            label: [
              formatPlanningDay(locale, date),
              ...batches.map(
                (entry) => `${t(dayStatus(entry.status))} · ${entry.completedCount ?? entry.batch.positions.length}`,
              ),
            ].join('. '),
          };
        }}
        renderDayContent={(date) => {
          const entries = markerByDate.get(date) ?? [];
          if (!entries.length) return null;
          const count = entries.reduce((sum, entry) => sum + (entry.completedCount ?? entry.batch.positions.length), 0);
          const status = entries.some((entry) => entry.status === 'planned')
            ? '●'
            : entries.some((entry) => entry.status === 'completed')
              ? '✓'
              : entries.some((entry) => entry.status === 'draft')
                ? '○'
                : '–';
          return (
            <span aria-hidden="true" className="block text-center text-xs">
              {status} {count}
            </span>
          );
        }}
        legend={
          <p className="text-xs text-stone-600 dark:text-stone-400">
            ○ {t('timeline.calendarDraftSelection')} · ● {t('timeline.activityScheduled')} · ✓ {t('timeline.completed')}
          </p>
        }
      />
      {!day && <p className="text-sm">{t('timeline.chooseTransplantDay')}</p>}
      {day && (
        <section aria-label={formatPlanningDay(locale, day)} className="space-y-3">
          <h5 className="font-semibold">{formatPlanningDay(locale, day)}</h5>
          {occurrences.map((entry) => (
            <div
              key={entry.id}
              className="space-y-2 rounded-lg border border-stone-200 p-3 text-sm dark:border-stone-700"
            >
              <p>
                {t(dayStatus(entry.status))} ·{' '}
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
              {entry.status === 'planned' && editing?.id !== entry.id && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    width="auto"
                    variant="secondary"
                    disabled={commitDisabled}
                    onClick={() => onEdit(entry.id)}
                  >
                    {t('timeline.editTransplantDate')}
                  </Button>
                  <Button type="button" width="auto" disabled={commitDisabled} onClick={() => onRecord(entry)}>
                    {t('timeline.done')}
                  </Button>
                  <Button
                    type="button"
                    width="auto"
                    variant="secondary"
                    disabled={commitDisabled}
                    onClick={() => onUnplan(entry.id)}
                  >
                    {t('timeline.unplanActivity')}
                  </Button>
                </div>
              )}
              {entry.status === 'planned' &&
                editing?.id !== entry.id &&
                homeGrownCount(entry.batch) > 0 &&
                sowingControls?.(entry, homeGrownCount(entry.batch))}
            </div>
          ))}
          {(canDraft || activeScheduled) && (
            <fieldset disabled={disabled} className="min-w-0 space-y-3">
              <TransplantPositionPicker
                key={batchKey}
                layout={layout}
                selected={batch.positions}
                selectable={available}
                assigned={assigned}
                scheduled={scheduled}
                planted={planted}
                onChange={(positions) =>
                  updateBatch(
                    positions,
                    defaultHomeGrown && homeGrown === batch.positions.length
                      ? positions.length
                      : Math.min(homeGrown, positions.length),
                  )
                }
              />
              {batch.positions.length > 0 && (
                <>
                  <div className="flex flex-wrap items-end gap-3">
                    <HomeGrownCountField
                      key={batchKey}
                      count={homeGrown}
                      maximum={batch.positions.length}
                      onCount={(count) => updateBatch(batch.positions, count)}
                    />
                    <p className="py-2 text-sm">
                      {t('timeline.plannedPurchasedCount', { count: batch.positions.length - homeGrown })}
                    </p>
                  </div>
                  {homeGrown > 0 && !activeScheduled && activeDraft && sowingControls?.(activeDraft, homeGrown)}
                  {activeDraft && !activeScheduled && (
                    <details>
                      <summary className="min-h-11 cursor-pointer content-center text-sm">
                        {t('timeline.notes')}
                      </summary>
                      <textarea
                        className={field}
                        value={draftNotes ?? ''}
                        maxLength={MAX_NOTES_LENGTH}
                        aria-label={t('timeline.notes')}
                        onChange={(event) => onDraftNotes(event.target.value)}
                      />
                    </details>
                  )}
                </>
              )}
              {activeScheduled ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    width="auto"
                    disabled={!valid || commitDisabled}
                    onClick={() => onSave(activeScheduled.id)}
                  >
                    {t('timeline.saveTransplantDate')}
                  </Button>
                  <Button
                    type="button"
                    width="auto"
                    variant="secondary"
                    onClick={() => onCancelEdit(activeScheduled.id)}
                  >
                    {t('timeline.cancel')}
                  </Button>
                </div>
              ) : (
                activeDraft && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      width="auto"
                      disabled={!valid || commitDisabled}
                      onClick={() => onSchedule(activeDraft.id)}
                    >
                      {t('timeline.scheduleOne')}
                    </Button>
                    <Button
                      type="button"
                      width="auto"
                      variant="secondary"
                      disabled={!valid || commitDisabled}
                      onClick={() => onRecord(activeDraft)}
                    >
                      {t('timeline.done')}
                    </Button>
                    <Button type="button" width="auto" variant="secondary" onClick={() => onClear(activeDraft.id)}>
                      {t('timeline.clearTransplantDate')}
                    </Button>
                  </div>
                )
              )}
            </fieldset>
          )}
        </section>
      )}
    </div>
  );
}
