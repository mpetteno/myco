/*
 * What the notice over the bed's drawing says of a plan that is not saved, the same on a phone inside
 * the panel that covers it. See docs/areas.md, "Editor".
 */

import type { PlanArea } from '@/domain/layout/areaPlan';
import { areaFieldProblems } from '@/domain/layout/planFieldProblems';
import type { BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { messageText } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import { fieldProblemName } from './fieldProblemNames';

/**
 * Why the plan is not saved, one text for each reason: the last refused action, and what the plan's
 * check found. `shown` is the area whose fields are on the screen: a value to correct is told under
 * its own field there, and is named here when no field of that area says anything.
 */
export function bedPlanReasons(
  { error, validationError, fieldProblem, areaPlan }: BedPlanView,
  shown: PlanArea | undefined,
  t: Translator,
): string[] {
  const reasons = error ? [error] : [];
  if (!validationError || (fieldProblem && shown && areaFieldProblems(shown).length)) return reasons;
  const reason = fieldProblem
    ? t('editor.fieldNotSaved', {
        area: areaPlan.areas.indexOf(fieldProblem.area) + 1,
        field: messageText(t, fieldProblemName(fieldProblem)),
      })
    : validationError;
  return reason === error ? reasons : [...reasons, reason];
}
