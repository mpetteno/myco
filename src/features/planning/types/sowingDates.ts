/*
 * The dates of a sowing card and what its calendar can change.
 */

import type { PlanItem } from '@/domain/activities/draftActivities';

/** One seedbed sowing of a card on its day, with how many plants it sows. */
export type SowingDate = {
  id: string;
  date: string;
  count: number;
  actual?: number;
  status: PlanItem['kind'];
};

/** What the sowing calendar can change: which sowing is chosen, its date, and a new sowing. */
export type SowingDateActions = {
  onSelect: (id: string) => void;
  onDate: (id: string, date: string) => void;
  onAdd: (date: string) => void;
};
