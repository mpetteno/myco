/*
 * Signing out of the garden editor: refused while a correction has changes or an open bed's
 * plan is unsaved, and otherwise after the queued saves, staying put when one failed.
 */

import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';
import type { GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import { dataError } from '@/shared/errors/dataError';
import { useWorkspaceBeforeSignOut } from '@/shared/navigation/workspaceNavigationContext';

/** What the check needs: the host, the save queue, and whether an open bed's plan is unsaved. */
export type GardenSignOutScope = {
  readonly host: GardenEditorHost;
  readonly persistence: GardenPersistence;
  readonly bedUnsaved: () => boolean;
};

export function useGardenSignOutCheck({ host, persistence, bedUnsaved }: GardenSignOutScope): void {
  useWorkspaceBeforeSignOut(async () => {
    if (host.kind === 'correction' && host.hasLocalChanges()) return dataError('workspace.discardHelp');
    if (bedUnsaved()) return dataError('editor.finishAreaSignout');
    return persistence.beforeLeaving();
  });
}
