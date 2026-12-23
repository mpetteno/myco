import { positionCropKey } from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { TransplantCardGroup } from '@/domain/activities/planCards';
import { areaHasTransplantWork, transplantCardPositions } from '@/domain/activities/planPositions';
import { transplantArea } from '@/domain/activities/transplantPositions';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import { DraftActivityDisclosure } from '@/features/planning/components/DraftActivityDisclosure';
import { PlantingMethodButtons } from '@/features/planning/components/rows/PlantingMethodButtons';
import { ActivityReadiness } from '@/features/planning/components/timing/ActivityReadiness';
import type { DraftPlanner } from '@/features/planning/hooks/plannerContext';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import type { TransplantDay, TransplantDayActions } from '@/features/planning/types/transplantDays';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';

import { PlanItemCard } from './PlanItemCard';
import { TransplantDateCard } from './TransplantDateCard';
import { TransplantDaySowing } from './TransplantDaySowing';

/** An area's transplants of one crop as a card: its days, the positions each one takes and the sowing behind them. */
export function TransplantCard({ card }: { card: TransplantCardGroup }) {
  const { t } = useI18n();
  // The card reads most of what the planner shows and does.
  const planner: DraftPlanner = { ...usePlannerView(), ...usePlannerActions() };
  const {
    review,
    garden,
    today,
    seedbedEvents,
    disabled,
    hasRemovals,
    needsDraftSave,
    plannedRows,
    related,
    completed,
    timingFor,
    newRow,
    positionPlans,
    transplantTimingActivity,
    shownDayByCard,
    showTransplantDay,
    scheduledEdits,
    changeRow,
    addRow,
    clearTransplantDay,
  } = planner;
  const scope = card.proposal;
  const draftItems = card.items.flatMap((item) => (item.kind === 'draft' ? [item.row] : []));
  const relatedItems = card.items.flatMap((item) => (item.kind === 'draft' ? [] : [item.activity]));
  const cropKey =
    draftItems.map(positionCropKey).find(Boolean) ??
    relatedItems.find((row) => row.transplantBatch)?.transplantBatch?.cropKey;
  const title = draftItems[0]?.title ?? relatedItems[0]?.title ?? t('activity.type.transplant');
  const dates = cardDays(card, positionPlans);
  const chosen = shownDayByCard[card.id] ?? nearestDay(dates, today);
  const activeDraft = dates.find((entry) => entry.status === 'draft' && entry.date === chosen);
  const currentDraft = draftItems.find((row) => row.id === activeDraft?.id);
  const currentScheduled = dates.find(
    (entry) => entry.date === chosen && entry.status === 'planned' && scheduledEdits[entry.id],
  );
  const edit = currentScheduled && scheduledEdits[currentScheduled.id];
  const layout = transplantArea(edit?.activity.plannedSnapshot ?? garden, scope) ?? transplantArea(review.base, scope);
  if (!cropKey || !layout)
    return card.items
      .filter((item) => item.kind !== 'draft')
      .map((item) => (
        <DraftActivityDisclosure key={item.id} title={item.activity.title}>
          {cropKey && <p className={warningText}>{t('planning.fixTransplantArea')}</p>}
          <PlanItemCard item={item} />
        </DraftActivityDisclosure>
      ));
  const positions = transplantCardPositions(layout, cropKey, review, {
    scope,
    editedActivityId: edit?.activity.id,
    drafts: dates.flatMap((entry) =>
      entry.status === 'draft' ? [{ id: entry.id, positions: entry.batch.positions }] : [],
    ),
    activeDraftId: activeDraft?.id,
    otherEdits: relatedItems.flatMap((item) =>
      item.id !== edit?.activity.id ? (scheduledEdits[item.id]?.batch.positions ?? []) : [],
    ),
  });
  const summary = t('planning.transplantCardSummary', positions.counts);
  const line =
    draftItems.find((row) => row.seedbedLines?.length)?.seedbedLines?.[0] ??
    relatedItems.find((row) => row.seedbedLines?.length)?.seedbedLines?.[0];
  function selectDay(day: string) {
    if (!dates.some((entry) => entry.date === day && (entry.status === 'planned' || entry.status === 'draft'))) {
      const undated = dates.find((entry) => entry.status === 'draft' && !entry.date);
      if (undated) changeRow(undated.id, { plannedDate: day });
    }
    showTransplantDay(card.id, day);
  }
  function updateDraft(batch: TransplantBatch) {
    if (currentDraft && !batch.positions.length) clearTransplantDay(currentDraft);
    else if (activeDraft) changeRow(activeDraft.id, { transplantBatch: batch });
    else if (batch.positions.length && line) {
      const row = newRow(
        { ...scope, type: 'transplant', transplantCropKey: batch.cropKey, seedbedLines: [line] },
        { automatic: false },
      );
      addRow({ ...row, title, plannedDate: chosen, transplantBatch: batch });
    }
  }
  const areaHasWork = areaHasTransplantWork(scope, [...related, ...completed], plannedRows);
  return (
    <DraftActivityDisclosure id={card.id} title={title} summary={summary}>
      {!areaHasWork && <PlantingMethodButtons scope={scope} method="transplant" disabled={disabled || hasRemovals} />}
      <TransplantDateCard
        calendar={{
          today,
          day: chosen,
          onDay: selectDay,
          dates,
          timing: draftItems[0] ? timingFor(draftItems[0]) : undefined,
        }}
        positions={{
          layout,
          available: positions.available,
          assigned: positions.assigned,
          scheduled: positions.scheduled,
          planted: positions.planted,
          cropKey,
        }}
        selection={{
          activeDraft,
          editing: currentScheduled && edit ? { id: currentScheduled.id, batch: edit.batch } : undefined,
          draftNotes: currentDraft?.notes,
        }}
        disabled={disabled}
        commitDisabled={disabled || needsDraftSave}
        actions={transplantActions(planner, { draftItems, currentDraft, onDraft: updateDraft })}
        renderSowing={
          line ? (entry, count) => <TransplantDaySowing entry={entry} line={line} count={count} /> : undefined
        }
      />
      {currentDraft && (
        <ActivityReadiness
          review={review}
          proposal={transplantTimingActivity(currentDraft)}
          events={seedbedEvents}
          today={today}
          outdoor
        />
      )}
    </DraftActivityDisclosure>
  );
}

// One entry per transplant of the card that has positions: drafts take theirs from the position plans.
function cardDays(card: TransplantCardGroup, plans: DraftPlanner['positionPlans']): TransplantDay[] {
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
    const batch = item.activity.transplantBatch;
    return batch
      ? [
          {
            id: item.id,
            date: item.activity.date,
            status: item.kind === 'scheduled' ? 'planned' : item.kind,
            batch,
            completedCount: item.activity.completedTransplantPositions?.length,
            completedSeedbedCount: item.activity.completedTransplantSeedbedCount,
          },
        ]
      : [];
  });
}

// The first dated day from `from` on, else the latest one, else none.
function nearestDay(dates: readonly TransplantDay[], from: string): string {
  const days = dates
    .filter((entry) => entry.date)
    .map((entry) => entry.date)
    .sort();
  return days.find((date) => date >= from) ?? days.at(-1) ?? '';
}

// What the date card can change, on the planner and on the card's draft rows.
function transplantActions(
  planner: DraftPlanner,
  {
    draftItems,
    currentDraft,
    onDraft,
  }: { draftItems: readonly DraftActivity[]; currentDraft?: DraftActivity; onDraft: (batch: TransplantBatch) => void },
): TransplantDayActions {
  const { changeRow, clearTransplantDay, relatedById } = planner;
  return {
    onDraft,
    onDraftNotes: (notes) => currentDraft && changeRow(currentDraft.id, { notes }),
    onEdit: (id) => void planner.beginScheduledEdit(id),
    onCancelEdit: planner.clearScheduledEdit,
    onChangeEdit: planner.changeScheduledBatch,
    onSave: (id) => void planner.saveScheduledEdit(id),
    onSchedule: () => currentDraft && void planner.schedule([currentDraft]),
    onRecord: (entry) => {
      if (entry.status === 'draft' && currentDraft) planner.openRecordDialog(currentDraft);
      const activity = relatedById.get(entry.id);
      if (entry.status === 'planned' && activity) void planner.openRecordDialogForActivity(activity);
    },
    onUnplan: planner.unplanDisabled
      ? undefined
      : (id) => {
          const activity = relatedById.get(id);
          if (activity) void planner.unplan(activity);
        },
    onClear: (id) => {
      const row = draftItems.find((row) => row.id === id);
      if (row) clearTransplantDay(row);
    },
  };
}
