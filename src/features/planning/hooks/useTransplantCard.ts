/*
 * What a transplant card shows and can change: its days, the chosen one, the positions
 * of the area and who holds them, and the draft or scheduled transplant in hand. The
 * card's parts take these as they are.
 */

import { withAreaNumbers } from '@/domain/activities/areaMark';
import { transplantDay } from '@/domain/activities/cropTurns';
import { positionCropKey, positionCropScopeKey } from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { TransplantCardGroup } from '@/domain/activities/planCards';
import { cropHasTransplantWork, transplantCardPositions } from '@/domain/activities/planPositions';
import { rowAreaNumbers } from '@/domain/activities/planReview';
import { transplantArea } from '@/domain/activities/transplantPositions';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import type {
  CardTurns,
  TransplantCalendar,
  TransplantDay,
  TransplantDayActions,
  TransplantPositions,
  TransplantSelection,
} from '@/features/planning/types/transplantDays';
import { itemSummary } from '@/features/planning/utils/itemSummary';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { DraftPlanner } from './plannerContext';
import { usePlannerActions, usePlannerView } from './plannerContext';

/** The days of a transplant card whose crop has positions in its area. */
export type TransplantCardDays = {
  title: string;
  /** The day of its only transplant, when it takes every plant, else how many positions are scheduled, planted and left. */
  summary: string;
  /** True once the crop has a transplant on the calendar or done, or a draft with positions. */
  hasWork: boolean;
  calendar: TransplantCalendar;
  positions: TransplantPositions;
  selection: TransplantSelection;
  actions: TransplantDayActions;
  /** The draft row of the chosen day, if it has one. */
  currentDraft?: DraftActivity;
  /** The seedbed line the card's transplants come from, if any. */
  line?: SeedbedLine;
  /** The turns of an area planted a part at a time. */
  turns?: CardTurns;
};

/** The card's crop, and its days once the crop has positions in the area. */
export function useTransplantCard(card: TransplantCardGroup): { cropKey?: string; days?: TransplantCardDays } {
  const { t, locale } = useI18n();
  // The card reads most of what the planner shows and does.
  const planner: DraftPlanner = { ...usePlannerView(), ...usePlannerActions() };
  const { review, garden, today, projectedRows, related, completed, positionPlans, scheduledEdits } = planner;
  const { timingFor, newRow, showTransplantDay, changeRow, addRow, clearTransplantDay } = planner;
  const scope = card.proposal;
  const draftItems = card.items.flatMap((item) => (item.kind === 'draft' ? [item.row] : []));
  const relatedItems = card.items.flatMap((item) => (item.kind === 'draft' ? [] : [item.activity]));
  const cropKey =
    draftItems.map(positionCropKey).find(Boolean) ??
    relatedItems.find((row) => row.transplantBatch)?.transplantBatch?.cropKey;
  const dates = cardDays(card, positionPlans);
  const chosen = planner.shownDayByCard[card.id] ?? nearestDay(dates, today);
  const activeDraft = dates.find((entry) => entry.status === 'draft' && entry.date === chosen);
  const currentDraft = draftItems.find((row) => row.id === activeDraft?.id);
  const currentScheduled = dates.find(
    (entry) => entry.date === chosen && entry.status === 'planned' && scheduledEdits[entry.id],
  );
  const edit = currentScheduled && scheduledEdits[currentScheduled.id];
  // The plants of a turn, or of a transplant without a day, that nobody chose by hand.
  const sharedOut = (id: string) =>
    draftItems.some((row) => row.id === id && (row.proposal?.turn || !row.plannedDate) && !row.transplantBatch);
  const layout = transplantArea(edit?.activity.plannedSnapshot ?? garden, scope) ?? transplantArea(review.base, scope);
  if (!cropKey || !layout) return { cropKey };
  const { available, taken, counts } = transplantCardPositions(layout, cropKey, review, {
    scope,
    editedActivityId: edit?.activity.id,
    drafts: dates.flatMap((entry) =>
      entry.status === 'draft' && (entry.date || !sharedOut(entry.id))
        ? [{ id: entry.id, positions: entry.batch.positions, shared: sharedOut(entry.id) }]
        : [],
    ),
    activeDraftId: activeDraft?.id,
    otherEdits: relatedItems.flatMap((item) =>
      item.id !== edit?.activity.id ? (scheduledEdits[item.id]?.batch.positions ?? []) : [],
    ),
  });
  const line =
    draftItems.find((row) => row.seedbedLines?.length)?.seedbedLines?.[0] ??
    relatedItems.find((row) => row.seedbedLines?.length)?.seedbedLines?.[0];
  const turns = cardTurns(planner, card.id, positionCropScopeKey({ ...scope, transplantCropKey: cropKey }));
  const wholeCrop = { ...scope, turn: undefined, type: 'transplant' as const, transplantCropKey: cropKey };
  const newTransplant = () => newRow({ ...wholeCrop, seedbedLines: line && [line] }, { automatic: false });
  // The titles of the turns count them; the card stands for all of them.
  const named = turns ? newTransplant() : draftItems.at(0);
  const written = named?.title ?? relatedItems.at(0)?.title ?? t('activity.type.transplant');
  const numbers = named ? rowAreaNumbers(named, { garden, base: review.base }) : relatedItems.at(0)?.areaNumbers;
  const title = withAreaNumbers(written, numbers);
  // The calendar advises on the day of the turn shown, else of the next one without a date.
  const timedRow = currentDraft ?? draftItems.find((row) => !row.plannedDate) ?? draftItems[0];
  function selectDay(day: string) {
    if (!dates.some((entry) => entry.date === day && (entry.status === 'planned' || entry.status === 'draft'))) {
      const drafts = dates.filter((entry) => entry.status === 'draft');
      // With every plant on one day of the draft, another day moves them there.
      const moved = drafts.length === 1 && !turns && !counts.remaining ? drafts[0] : undefined;
      const dated = drafts.find((entry) => !entry.date) ?? moved;
      if (dated) changeRow(dated.id, { plannedDate: day });
    }
    showTransplantDay(card.id, day);
  }
  function updateDraft(batch: TransplantBatch) {
    if (currentDraft && !batch.positions.length) clearTransplantDay(currentDraft);
    else if (activeDraft) changeRow(activeDraft.id, { transplantBatch: batch });
    else if (batch.positions.length && line) {
      const row = newTransplant();
      addRow({ ...row, title: written, plannedDate: chosen, transplantBatch: batch });
    }
  }
  const [first] = card.items;
  const whole = card.items.length === 1 && !turns && (!counts.remaining || sharedOut(first.id));
  const days: TransplantCardDays = {
    title,
    summary: whole ? itemSummary(first, { t, locale }) : t('planning.transplantCardSummary', counts),
    hasWork: cropHasTransplantWork(scope, cropKey, [...related, ...completed], projectedRows),
    calendar: {
      today,
      day: chosen,
      onDay: selectDay,
      dates,
      timing: timedRow && timingFor(timedRow),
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
    turns,
  };
  return { cropKey, days };
}

// The turns of the card's crop and what their list can change, or nothing for an area planted at once.
function cardTurns(planner: DraftPlanner, cardId: string, key: string): CardTurns | undefined {
  const list = planner.turns.get(key);
  if (!list?.length) return undefined;
  const onShow = (day: string) => planner.showTransplantDay(cardId, day);
  return {
    list,
    changing: new Set(list.map(({ id }) => id).filter((id) => planner.scheduledEdits[id])),
    onShow,
    onDate: (id, day) => {
      planner.changeRow(id, { plannedDate: day });
      onShow(day);
    },
    onMove: (id, day) =>
      void planner.moveTransplant(id, day).then((moved) => {
        if (moved) onShow(day);
      }),
    onRecord: (id) => {
      const row = planner.projectedRows.find((planned) => planned.id === id);
      const activity = planner.relatedById.get(id);
      if (row) planner.openRecordDialog(row);
      else if (activity) void planner.openRecordDialogForActivity(activity);
    },
  };
}

// One entry per transplant of the card that has positions, on the day it was done or is for: drafts
// take their positions from the position plans.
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
            date: transplantDay(item.activity),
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
