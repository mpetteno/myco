/*
 * Why a value of an area cannot be saved, for the field that holds it to say. The plan's own check
 * decides whether the plan is saved. See docs/areas.md, "Editor".
 */

import type { PlanArea } from '@/domain/layout/areaPlan';
import { areaFieldProblems } from '@/domain/layout/planFieldProblems';
import type { AreaField } from '@/domain/layout/planFieldProblems';
import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** Why the value of a field cannot be saved, or undefined; `part` says which of several such fields. */
export type FieldReasons = (field: AreaField, part?: string) => string | undefined;

/** The errors of an area's fields, in the reader's language. */
export function useFieldReasons(area: PlanArea): FieldReasons {
  const { t } = useI18n();
  const problems = areaFieldProblems(area);
  return (field, part) => {
    const problem = problems.find((item) => item.field === field && (part === undefined || item.part === part));
    return problem && messageText(t, problem.error);
  };
}
