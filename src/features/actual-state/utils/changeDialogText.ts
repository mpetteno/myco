/*
 * The words of the dialog of a change, for each action: its title and submit label, and the help
 * shown above its fields.
 */

import type { DialogAction } from '@/features/actual-state/types/gardenChange';
import type { TranslationKey } from '@/shared/i18n/i18n';

const actionLabels = {
  rename: 'workspace.rename',
  copy: 'workspace.newDraft',
  done: 'timeline.done',
  correct: 'timeline.saveCorrection',
  revise: 'timeline.reschedule',
  cancel: 'timeline.cancelPlan',
  deleteRecord: 'timeline.deleteRecord',
  remove: 'timeline.remove',
} satisfies Record<DialogAction, TranslationKey>;

const actionHelp = {
  done: 'timeline.doneHelp',
  correct: 'timeline.correctHelp',
  remove: 'timeline.removeHelp',
  deleteRecord: 'timeline.deleteRecordHelp',
  copy: 'timeline.help',
  rename: 'timeline.help',
  revise: 'timeline.help',
  cancel: 'timeline.help',
} satisfies Record<DialogAction, TranslationKey>;

/** The dialog's title, also its submit label. */
export function actionLabelKey(action: DialogAction): TranslationKey {
  return actionLabels[action];
}

/** The help above the fields; recording a planned activity of a draft has its own. */
export function actionHelpKey(action: DialogAction, draftActivity: boolean): TranslationKey {
  if (action === 'done' && draftActivity) return 'timeline.activityDoneHelp';
  return actionHelp[action];
}
