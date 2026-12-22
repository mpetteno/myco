/*
 * Signing out of the garden editor: refused while a correction has changes or an open bed's
 * plan is unsaved, and otherwise after the queued saves, staying put when one failed.
 */

import type { GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceBeforeSignOut } from '@/shared/navigation/workspaceNavigationContext';

/** What the check needs: the session, the save queue, and whether an open bed's plan is unsaved. */
export type GardenSignOutScope = {
  readonly session: GardenSession;
  readonly persistence: GardenPersistence;
  readonly bedUnsaved: () => boolean;
};

export function useGardenSignOutCheck({ session, persistence, bedUnsaved }: GardenSignOutScope): void {
  const { t } = useI18n();
  useWorkspaceBeforeSignOut(async () => {
    if (session.kind === 'correction' && session.hasLocalChanges()) return t('timeline.discardHelp');
    if (bedUnsaved()) return t('editor.finishAreaSignout');
    return persistence.beforeLeaving();
  });
}
