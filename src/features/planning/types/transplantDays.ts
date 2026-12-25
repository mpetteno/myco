/*
 * The transplant days of a card and the groups of values its date card takes: the calendar,
 * the positions, the transplant being edited and what the card can change.
 */

import type { TakenPositions } from '@/domain/activities/planPositions';
import type { TransplantArea, TransplantBatch } from '@/domain/activities/transplantPositions';
import type { ActivityTiming } from '@/domain/advice/activityTiming';

/** One transplant of a card on its day, with the positions it takes. */
export type TransplantDay = {
  id: string;
  date: string;
  status: 'draft' | 'planned' | 'completed' | 'cancelled';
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
