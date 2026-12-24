/*
 * What a transplant card shows and can change: its days, the chosen one, the positions
 * of the area and who holds them, and the draft or scheduled transplant in hand. The
 * card's parts take these as they are.
 */

import { positionCropKey } from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { TransplantCardGroup } from '@/domain/activities/planCards';
import { areaHasTransplantWork, transplantCardPositions } from '@/domain/activities/planPositions';
import { transplantArea } from '@/domain/activities/transplantPositions';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import type {
  TransplantCalendar,
  TransplantDay,
  TransplantDayActions,
  TransplantPositions,
  TransplantSelection,
} from '@/features/planning/types/transplantDays';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { DraftPlanner } from './plannerContext';
import { usePlannerActions, usePlannerView } from './plannerContext';

/** The days of a transplant card whose crop has positions in its area. */
export type TransplantCardDays = {
  title: string;
  /** How many positions are scheduled, planted and left. */
  summary: string;
  /** True once the area has a transplant on the calendar or done, or a draft with positions. */
  areaHasWork: boolean;
  calendar: TransplantCalendar;
  positions: TransplantPositions;
  selection: TransplantSelection;
  actions: TransplantDayActions;
  /** The draft row of the chosen day, if it has one. */
  currentDraft?: DraftActivity;
  /** The seedbed line the card's transplants come from, if any. */
  line?: SeedbedLine;
};

/** The card's crop, and its days once the crop has positions in the area. */
export function useTransplantCard(card: TransplantCardGroup): { cropKey?: string; days?: TransplantCardDays } {
  const { t } = useI18n();
  // The card reads most of what the planner shows and does.
  const planner: DraftPlanner = { ...usePlannerView(), ...usePlannerActions() };
  const { review, garden, today, plannedRows, related, completed, positionPlans, scheduledEdits } = planner;
  const { timingFor, newRow, showTransplantDay, changeRow, addRow, clearTransplantDay } = planner;
  const scope = card.proposal;
  const draftItems = card.items.flatMap((item) => (item.kind === 'draft' ? [item.row] : []));
  const relatedItems = card.items.flatMap((item) => (item.kind === 'draft' ? [] : [item.activity]));
  const cropKey =
    draftItems.map(positionCropKey).find(Boolean) ??
    relatedItems.find((row) => row.transplantBatch)?.transplantBatch?.cropKey;
  const title = draftItems[0]?.title ?? relatedItems[0]?.title ?? t('activity.type.transplant');
  const dates = cardDays(card, positionPlans);
  const chosen = planner.shownDayByCard[card.id] ?? nearestDay(dates, today);
  const activeDraft = dates.find((entry) => entry.status === 'draft' && entry.date === chosen);
  const currentDraft = draftItems.find((row) => row.id === activeDraft?.id);
  const currentScheduled = dates.find(
    (entry) => entry.date === chosen && entry.status === 'planned' && scheduledEdits[entry.id],
  );
  const edit = currentScheduled && scheduledEdits[currentScheduled.id];
  const layout = transplantArea(edit?.activity.plannedSnapshot ?? garden, scope) ?? transplantArea(review.base, scope);
  if (!cropKey || !layout) return { cropKey };
  const { available, taken, counts } = transplantCardPositions(layout, cropKey, review, {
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
  const days: TransplantCardDays = {
    title,
    summary: t('planning.transplantCardSummary', counts),
    areaHasWork: areaHasTransplantWork(scope, [...related, ...completed], plannedRows),
    calendar: {
      today,
      day: chosen,
      onDay: selectDay,
      dates,
      timing: draftItems[0] ? timingFor(draftItems[0]) : undefined,
    },
    positions: { layout, available, taken, cropKey },
    selection: {
      activeDraft,
      editing: currentScheduled && edit ? { id: currentScheduled.id, batch: edit.batch } : undefined,
      draftNotes: currentDraft?.notes,
    },
    actions: transplantActions(planner, { draftItems, currentDraft, onDraft: updateDraft }),
    currentDraft,
    line,
  };
  return { cropKey, days };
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
