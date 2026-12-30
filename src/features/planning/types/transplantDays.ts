/*
 * The transplant days of a card and the groups of values its date card takes: the calendar,
 * the positions, the transplant being edited and what the card can change.
 */

import type { ActivityStatus } from '@/domain/activities/activities';
import type { TakenPositions } from '@/domain/activities/planPositions';
import type { PlannedTurn } from '@/domain/activities/planTurns';
import type { TransplantArea, TransplantBatch } from '@/domain/activities/transplantPositions';
import type { ActivityTiming } from '@/domain/advice/activityTiming';

/** One transplant of a card on its day, with the positions it takes. */
export type TransplantDay = {
  id: string;
  date: string;
  status: ActivityStatus | 'draft';
  batch: TransplantBatch;
  completedCount?: number;
  completedSeedbedCount?: number;
};

/** The card's calendar: the chosen day and every transplant day of the card. */
export type TransplantCalendar = {
  today: string;
  day: string;
  onDay: (day: string) => void;
  dates: readonly TransplantDay[];
  timing?: ActivityTiming;
};

/** The area's positions for the crop and who already uses them. */
export type TransplantPositions = {
  layout: TransplantArea;
  available: readonly string[];
  taken: TakenPositions;
  cropKey: string;
};

/** The draft of the chosen day, or the scheduled transplant being changed. */
export type TransplantSelection = {
  activeDraft?: TransplantDay;
  editing?: { id: string; batch: TransplantBatch };
  draftNotes?: string;
};

/** What the date card can change. */
export type TransplantDayActions = {
  onDraft: (batch: TransplantBatch) => void;
  onDraftNotes: (notes: string) => void;
  onEdit: (id: string) => void;
  onCancelEdit: (id: string) => void;
  onChangeEdit: (id: string, batch: TransplantBatch) => void;
  onSave: (id: string) => void;
  onSchedule: (id: string) => void;
  onRecord: (entry: TransplantDay) => void;
  /** Absent while no activity may be unplanned. */
  onUnplan?: (id: string) => void;
  onClear: (id: string) => void;
};

/** The turns of a card whose area is planted a part at a time, and what its list can change. */
export type CardTurns = {
  list: readonly PlannedTurn[];
  /** The turns on the calendar whose plants are being changed: one is moved or recorded once they are saved or left. */
  changing: ReadonlySet<string>;
  /** Gives a turn of the plan its day, or takes it away. */
  onDate: (id: string, day: string) => void;
  /** Moves a turn that is on the calendar to another day. */
  onMove: (id: string, day: string) => void;
  /** Records a turn as done, on a day the dialog asks. */
  onRecord: (id: string) => void;
  /** Shows a day of the card, with its plants. */
  onShow: (day: string) => void;
};
