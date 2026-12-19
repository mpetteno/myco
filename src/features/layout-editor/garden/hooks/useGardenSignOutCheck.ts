/*
 * Signing out of the garden editor: refused while a history version or an invalid bed is open,
 * and otherwise after the queued saves, staying put when one failed.
 */

import type { Bed } from '@/domain/layout/bed';
import type { GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceBeforeSignOut } from '@/shared/navigation/workspaceNavigationContext';

/** What the check needs: the session, the save queue and the bed being edited. */
export type GardenSignOutScope = {
  readonly session: GardenSession;
  readonly persistence: GardenPersistence;
  readonly editingBed: Bed | undefined;
  readonly bedDraftValid: boolean;
};

export function useGardenSignOutCheck({ session, persistence, editingBed, bedDraftValid }: GardenSignOutScope): void {
  const { t } = useI18n();
  useWorkspaceBeforeSignOut(async () => {
    if (session.kind === 'correction' && session.hasLocalChanges()) return t('timeline.discardHelp');
    if (editingBed && !bedDraftValid) return t('editor.finishAreaSignout');
    return persistence.beforeLeaving();
  });
}
