/* A correction of a recorded seedbed, and how it is saved. */

import type { SeedbedAdjustment } from '@/domain/seedbed/recordedSeedbed';

export type SeedbedAdjustmentDetails = {
  kind: SeedbedAdjustment;
  date: string;
  cropKey: string;
  count: number;
  title: string;
  notes: string;
};

export type SaveSeedbedAdjustment = (requestId: string, details: SeedbedAdjustmentDetails) => Promise<void>;
