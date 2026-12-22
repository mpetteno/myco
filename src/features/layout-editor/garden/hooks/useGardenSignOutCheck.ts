/*
 * Signing out of the garden editor: refused while a correction has changes or an open bed's
 * plan is unsaved, and otherwise after the queued saves, staying put when one failed.
 */

import type { GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { dataError } from '@/shared/errors/dataError';
import { useWorkspaceBeforeSignOut } from '@/shared/navigation/workspaceNavigationContext';

/** What the check needs: the session, the save queue, and whether an open bed's plan is unsaved. */
export type GardenSignOutScope = {
  readonly session: GardenSession;
  readonly persistence: GardenPersistence;
  readonly bedUnsaved: () => boolean;
};

export function useGardenSignOutCheck({ session, persistence, bedUnsaved }: GardenSignOutScope): void {
  useWorkspaceBeforeSignOut(async () => {
    if (session.kind === 'correction' && session.hasLocalChanges()) return dataError('timeline.discardHelp');
    if (bedUnsaved()) return dataError('editor.finishAreaSignout');
    return persistence.beforeLeaving();
  });
}
