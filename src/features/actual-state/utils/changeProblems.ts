/*
 * What keeps work from being saved, and the field of its dialog that says so. The domain's checks
 * of an activity and of a record answer with the field themselves; the dialog adds the two fields
 * only it has. A problem that is about no single field is said above the fields.
 */

import { validateActivity } from '@/domain/activities/activities';
import type { ActivityDetails } from '@/domain/activities/activities';
import type { DetailsProblem, RecordDetails } from '@/domain/records/records';
import { messageText } from '@/shared/i18n/i18n';
import type { Message, Translator } from '@/shared/i18n/i18n';

/** The fields of a dialog of work that say what is wrong with them. */
export type ChangeField = keyof RecordDetails | 'confirmation' | 'homeGrown';

/** What keeps work from being saved, and the one field it is about when there is one. */
export type ChangeProblem = { readonly error: Message; readonly field?: ChangeField };

/** What a check of the domain answered, with the field it says it is about. */
export function answeredProblem(answer: DetailsProblem | null): ChangeProblem | null {
  return answer && { error: answer, field: answer.field };
}

/** What keeps work added without a draft from being saved. Work already done is not dated after `today`. */
export function addedWorkProblem(details: ActivityDetails, done: boolean, today: string): ChangeProblem | null {
  const problem = answeredProblem(validateActivity(details));
  if (problem || !done || details.plannedDate <= today) return problem;
  return { error: { key: 'activity.futureDate' }, field: 'date' };
}

/** What `field` says is wrong with it; nothing when the problem is not its own. */
export function fieldError(problem: ChangeProblem | null, field: ChangeField, t: Translator): string | undefined {
  return problem?.field === field ? messageText(t, problem.error) : undefined;
}

/** The problem in words when no field says it. */
export function unplacedError(problem: ChangeProblem | null, t: Translator): string | undefined {
  return problem && !problem.field ? messageText(t, problem.error) : undefined;
}
