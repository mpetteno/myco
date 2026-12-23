/*
 * What the notice over the bed's drawing says of a plan that is not saved, the same on a phone inside
 * the panel that covers it. See docs/areas.md, "Editor".
 */

import type { BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';

/**
 * Why the plan is not saved, one text for each reason that belongs to no field: the last refused
 * action, and what the plan's check found. A value to correct is told under its own field.
 */
export function bedPlanReasons({
  error,
  validationError,
  fieldProblem,
}: Pick<BedPlanView, 'error' | 'validationError' | 'fieldProblem'>): string[] {
  const reasons = [error, fieldProblem ? null : validationError].filter((reason) => !!reason);
  return [...new Set(reasons)].filter((reason) => reason !== null);
}
