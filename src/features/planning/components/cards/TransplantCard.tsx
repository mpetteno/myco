import type { TransplantCardGroup } from '@/domain/activities/planCards';
import { positionCropKey } from '@/domain/activities/plannerRows';
import { areaHasTransplantWork, transplantCardPositions } from '@/domain/activities/planPositions';
import { defaultTransplantSource, transplantArea } from '@/domain/activities/transplantPositions';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import { DraftActivityDisclosure } from '@/features/planning/components/DraftActivityGroups';
import { EstablishmentSelect } from '@/features/planning/components/rows/EstablishmentSelect';
import { ActivityReadiness } from '@/features/planning/components/timing/ActivityReadiness';
import type { Planner } from '@/features/planning/hooks/plannerContext';
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { PlanItemCard } from './PlanItemCard';
import type { TransplantDay } from './TransplantDateCard';
import { TransplantDateCard } from './TransplantDateCard';
import { TransplantDaySowing } from './TransplantDaySowing';

/** One entry per transplant of the card that has positions: drafts take theirs from the position plans. */
function cardDays(card: TransplantCardGroup, plans: Planner['positionPlans']): TransplantDay[] {
  return card.items.flatMap<TransplantDay>((item) => {
    if (item.kind === 'draft') {
      const batch = plans.get(item.id)?.batch;
      return batch?.positions.length
        ? [
            {
              id: item.id,
              date: item.row.plannedDate,
              status: 'draft',
              batch,
            },
          ]
        : [];
    }
    const batch = item.row.transplantBatch;
    return batch
      ? [
          {
            id: item.id,
            date: item.row.date,
            status: item.kind === 'scheduled' ? 'planned' : item.kind,
            batch,
            completedCount: item.row.completedTransplantPositions?.length,
            completedSeedbedCount: item.row.completedTransplantSeedbedCount,
          },
        ]
      : [];
  });
}

/** The first dated day from `from` on, else the latest one, else none. */
function nearestDay(dates: readonly TransplantDay[], from: string): string {
  const days = dates
    .filter((entry) => entry.date)
    .map((entry) => entry.date)
    .sort();
  return days.find((date) => date >= from) ?? days.at(-1) ?? '';
}

/** An area's transplants of one crop as a card: its days, the positions each one takes and the sowing behind them. */
export function TransplantCard({ card }: { card: TransplantCardGroup }) {
  const { t } = useI18n();
  const {
    review,
    garden,
    today,
    seedbedEvents,
    disabled,
    hasRemovals,
    needsDraftSave,
    baseRows,
    related,
    relatedById,
    completed,
    timingFor,
    newRow,
    positionPlans,
    transplantTimingActivity,
    transplantDays,
    setTransplantDays,
    scheduledEdits,
    setScheduledEdits,
    changeRow,
    addRow,
    clearTransplantDay,
    schedule,
    recordRow,
    recordScheduled,
    unplan,
    beginScheduledEdit,
    clearScheduledEdit,
    saveScheduledEdit,
  } = usePlanner();
  const scope = card.row;
  const draftItems = card.items.flatMap((item) => (item.kind === 'draft' ? [item.row] : []));
  const relatedItems = card.items.flatMap((item) => (item.kind === 'draft' ? [] : [item.row]));
  const cropKey =
    draftItems.map(positionCropKey).find(Boolean) ??
    relatedItems.find((row) => row.transplantBatch)?.transplantBatch?.cropKey;
  const title = draftItems[0]?.title ?? relatedItems[0]?.title ?? t('timeline.transplant');
  const dates = cardDays(card, positionPlans);
  const chosen = transplantDays[card.id] ?? nearestDay(dates, today);
  const activeDraft = dates.find((entry) => entry.status === 'draft' && entry.date === chosen);
  const currentDraft = draftItems.find((row) => row.id === activeDraft?.id);
  const currentScheduled = dates.find(
    (entry) => entry.date === chosen && entry.status === 'planned' && scheduledEdits[entry.id],
  );
  const edit = currentScheduled && scheduledEdits[currentScheduled.id];
  const layout = transplantArea(edit?.task.plannedSnapshot ?? garden, scope) ?? transplantArea(review.base, scope);
  if (!cropKey || !layout)
    return card.items
      .filter((item) => item.kind !== 'draft')
      .map((item) => (
        <DraftActivityDisclosure key={item.id} title={item.row.title}>
          <PlanItemCard item={item} />
        </DraftActivityDisclosure>
      ));
  const positions = transplantCardPositions(layout, cropKey, review, {
    scope,
    editedTaskId: edit?.task.id,
    drafts: dates.flatMap((entry) =>
      entry.status === 'draft' ? [{ id: entry.id, positions: entry.batch.positions }] : [],
    ),
    activeDraftId: activeDraft?.id,
    otherEdits: relatedItems.flatMap((item) =>
      item.id !== edit?.task.id ? (scheduledEdits[item.id]?.batch.positions ?? []) : [],
    ),
  });
  const summary = t('timeline.transplantCardSummary', positions.counts);
  const line =
    draftItems.find((row) => row.seedbedPlan?.length)?.seedbedPlan?.[0] ??
    relatedItems.find((row) => row.seedbedPlan?.length)?.seedbedPlan?.[0];
  function selectDay(day: string) {
    if (!dates.some((entry) => entry.date === day && (entry.status === 'planned' || entry.status === 'draft'))) {
      const undated = dates.find((entry) => entry.status === 'draft' && !entry.date);
      if (undated) changeRow(undated.id, { plannedDate: day });
    }
    setTransplantDays((current) => ({ ...current, [card.id]: day }));
  }
  function updateDraft(batch: TransplantBatch) {
    if (currentDraft && !batch.positions.length) clearTransplantDay(currentDraft);
    else if (activeDraft) changeRow(activeDraft.id, { transplantBatch: batch });
    else if (batch.positions.length && line) {
      const row = newRow(
        { ...scope, type: 'transplant', transplantCropKey: batch.cropKey, seedbedPlan: [line] },
        { automatic: false },
      );
      addRow({ ...row, title, plannedDate: chosen, transplantBatch: batch });
    }
  }
  const areaHasWork = areaHasTransplantWork(scope, [...related, ...completed], baseRows);
  return (
    <DraftActivityDisclosure id={card.id} title={title} summary={summary}>
      {!areaHasWork && <EstablishmentSelect scope={scope} method="transplant" disabled={disabled || hasRemovals} />}
      <TransplantDateCard
        today={today}
        day={chosen}
        onDay={selectDay}
        dates={dates}
        timing={draftItems[0] ? timingFor(draftItems[0]) : undefined}
        layout={layout}
        available={positions.available}
        assigned={positions.assigned}
        scheduled={positions.scheduled}
        planted={positions.planted}
        activeDraft={activeDraft}
        editing={currentScheduled && edit ? { id: currentScheduled.id, batch: edit.batch } : undefined}
        defaultHomeGrown={defaultTransplantSource(garden, scope, cropKey) === 'seedbed'}
        disabled={disabled}
        commitDisabled={disabled || needsDraftSave}
        cropKey={cropKey}
        onDraft={updateDraft}
        draftNotes={currentDraft?.notes}
        onDraftNotes={(notes) => currentDraft && changeRow(currentDraft.id, { notes })}
        onEdit={(id) => void beginScheduledEdit(id)}
        onCancelEdit={clearScheduledEdit}
        onChangeEdit={(id, batch) => setScheduledEdits((current) => ({ ...current, [id]: { ...current[id], batch } }))}
        onSave={(id) => void saveScheduledEdit(id)}
        onSchedule={() => currentDraft && void schedule([currentDraft])}
        onRecord={(entry) => {
          if (entry.status === 'draft' && currentDraft) recordRow(currentDraft);
          const task = relatedById.get(entry.id);
          if (entry.status === 'planned' && task) void recordScheduled(task);
        }}
        onUnplan={(id) => {
          const task = relatedById.get(id);
          if (task) void unplan(task);
        }}
        onClear={(id) => {
          const row = draftItems.find((row) => row.id === id);
          if (row) clearTransplantDay(row);
        }}
        renderSowing={
          line ? (entry, count) => <TransplantDaySowing entry={entry} line={line} count={count} /> : undefined
        }
      />
      {currentDraft && (
        <ActivityReadiness
          review={review}
          row={transplantTimingActivity(currentDraft)}
          events={seedbedEvents}
          today={today}
          outdoor
        />
      )}
    </DraftActivityDisclosure>
  );
}
