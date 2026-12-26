/* A correction of a recorded seedbed, and how it is saved. */

import type { SeedbedAdjustment } from '@/domain/seedbed/recordedSeedbed';

export type SeedbedAdjustmentDetails = {
  kind: SeedbedAdjustment;
  date: string;
  cropKey: string;
  count: number;
  title: string;
  notes: string;
  /** The paths of the photos sent with it. */
  photoPaths?: readonly string[];
};

/** Saves the adjustment with its own request id, kept until it is saved; rejects with why it was not. */
export type SaveSeedbedAdjustment = (details: SeedbedAdjustmentDetails) => Promise<void>;
