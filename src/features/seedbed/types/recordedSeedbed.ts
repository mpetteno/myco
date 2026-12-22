/*
 * What the recorded seedbed screen is drawn from, the loaded record and the crop chosen for notes,
 * and the counts typed when seedbed work is recorded done.
 */

import type { NoteTarget } from '@/domain/notes/noteModel';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedPlant } from '@/domain/seedbed/seedbed';

/** The counts typed for one line of seedbed work: sown or planted, lost and thrown away. */
export type ActualFields = Record<'actual' | 'lost' | 'discarded', string>;

/** The recorded seedbed as loaded: its events, or why they could not be read. */
export type RecordedSeedbedLoad = {
  /** Undefined while loading. */
  events?: readonly SeedbedEvent[];
  /** The load failure, worded for the screen. */
  error?: string;
  onRefresh: () => void;
};

/** The crop picked on the recorded seedbed, and its notes. */
export type SeedbedCropSelection = {
  selected?: string;
  onSelect: (key?: string) => void;
  onNotes: (target: NoteTarget) => void;
};

/** A crop still in the seedbed on the day, with how many plants remain. */
export type RemainingCrop = { key: string; crop: SeedbedPlant; count: number };
