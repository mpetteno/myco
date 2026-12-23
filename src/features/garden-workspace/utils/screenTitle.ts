/* What the workspace's screen is called in the title of the browser's tab. */

import type { PageScreen } from '@/features/garden-workspace/types/workspaceScreens';
import type { Translator } from '@/shared/i18n/i18n';

/** The screen in front: the planner, the notes, the calendar, the open draft or correction, or the page. */
export function screenTitle({ model, shown, data }: PageScreen, t: Translator): string {
  if (shown.draftPlanVisible) return t('planning.title');
  if (data.notes) return t('notes.title');
  if (data.fullCalendarOpen) return t('calendar.title');
  if (data.correction) return data.correction.record.title;
  if (model.page === 'drafts') return (!shown.draftListShown && data.draft?.title) || t('draft.list');
  return t(model.gardenView === 'seedbed' ? 'seedbed.title' : 'workspace.actualState');
}
