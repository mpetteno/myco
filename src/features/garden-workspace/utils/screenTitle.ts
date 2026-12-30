/* What the workspace's screen is called in the title of the browser's tab. */

import { withAreaNumbers } from '@/domain/activities/areaMark';
import type { PageScreen } from '@/features/garden-workspace/types/workspaceScreens';
import type { Translator } from '@/shared/i18n/i18n';

/**
 * The screen in front: the planner, the calendar, the notes, the open draft or correction, or the
 * page. None on a phone's recap, which names its own tabs (phoneTitle).
 */
export function screenTitle({ model, shown, data }: PageScreen, t: Translator): string | undefined {
  if (shown.phoneVisible) return undefined;
  if (shown.draftPlanVisible) return t('planning.title');
  if (data.fullCalendarOpen) return t('calendar.title');
  if (data.notes) return t('notes.title');
  if (data.correction) return withAreaNumbers(data.correction.record.title, data.correction.record.areaNumbers);
  if (model.page === 'drafts') return (!shown.draftListShown && data.draft?.title) || t('draft.list');
  return t(model.gardenView === 'seedbed' ? 'seedbed.title' : 'workspace.actualState');
}
