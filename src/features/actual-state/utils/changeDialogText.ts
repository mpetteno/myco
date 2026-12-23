/*
 * The words of the dialog of a change, for each action: its title and submit label, and the help
 * shown above its fields.
 */

import type { DialogAction } from '@/features/actual-state/types/gardenChange';
import type { TranslationKey } from '@/shared/i18n/i18n';

const actionLabels = {
  rename: 'draft.rename',
  copy: 'draft.new',
  done: 'activity.recordDone',
  correct: 'record.saveCorrection',
  revise: 'activity.edit',
  cancel: 'activity.cancel',
  deleteRecord: 'record.delete',
  remove: 'draft.delete',
} satisfies Record<DialogAction, TranslationKey>;

const actionHelp = {
  done: 'draft.recordHelp',
  correct: 'record.correctHelp',
  remove: 'draft.deleteHelp',
  deleteRecord: 'record.deleteHelp',
  copy: 'activity.planHelp',
  rename: 'activity.planHelp',
  revise: 'activity.planHelp',
  cancel: 'activity.planHelp',
} satisfies Record<DialogAction, TranslationKey>;

/** The dialog's title, also its submit label. */
export function actionLabelKey(action: DialogAction): TranslationKey {
  return actionLabels[action];
}

/** The help above the fields; recording a planned activity of a draft has its own. */
export function actionHelpKey(action: DialogAction, draftActivity: boolean): TranslationKey {
  if (action === 'done' && draftActivity) return 'activity.doneHelp';
  return actionHelp[action];
}
