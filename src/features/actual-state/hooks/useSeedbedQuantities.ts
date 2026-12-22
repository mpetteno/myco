/*
 * The quantities typed for seedbed work recorded as done: per line of the plan, how many were
 * sown or transplanted, lost and discarded. Each line starts at its planned count.
 */

import { useState } from 'react';

import type { Activity } from '@/domain/activities/gardenTimeline';
import type { ActualFields } from '@/features/seedbed/types/recordedSeedbed';

export type SeedbedQuantities = {
  readonly fields: readonly ActualFields[];
  /** Whether any line differs from its planned count, or has losses. */
  readonly changed: boolean;
  readonly setField: (index: number, field: keyof ActualFields, value: string) => void;
};

/** The quantities of the seedbed lines of `activity`. */
export function useSeedbedQuantities(activity: Activity | undefined): SeedbedQuantities {
  const [fields, setFields] = useState<readonly ActualFields[]>(() =>
    (activity?.seedbedLines ?? []).map((line) => ({ actual: String(line.planned), lost: '', discarded: '' })),
  );

  function setField(index: number, field: keyof ActualFields, value: string) {
    setFields((previous) => previous.map((entry, row) => (row === index ? { ...entry, [field]: value } : entry)));
  }

  return {
    fields,
    changed: fields.some(
      (field, index) =>
        field.actual !== String(activity?.seedbedLines?.[index]?.planned) || !!field.lost || !!field.discarded,
    ),
    setField,
  };
}
