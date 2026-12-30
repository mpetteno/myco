/*
 * The garden as two parts of the workspace read it, the same on every screen: the garden its
 * notes are kept in, and what the care to do is worked out from, which the workspace builds once
 * for all its screens.
 */

import type { CareGarden } from '@/features/calendar/types/careDue';
import type { WorkspaceParts } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type { ScreenShown } from '@/features/garden-workspace/types/workspaceScreens';
import type { WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import type { NotesGarden } from '@/features/notes/types/gardenNotes';

/**
 * The garden the notes are kept in: on a phone, places that could not be read are offered to be
 * read again.
 */
export function notesGarden(parts: WorkspaceParts, shown: ScreenShown): NotesGarden {
  return {
    id: parts.garden.id,
    name: parts.garden.name,
    targets: parts.targets,
    locationsUnavailable: shown.phoneLayout && parts.locationsUnavailable,
    onRetryLocations: parts.refreshPhone,
  };
}

/** What the care to do is worked out from: the garden as last recorded and its activities. */
export function careGarden({
  garden,
  today,
  actualGarden,
  activities,
}: Pick<WorkspaceState, 'garden' | 'today' | 'actualGarden' | 'activities'>): CareGarden {
  const { beds, location } = actualGarden;
  return { id: garden.id, today, beds, location, activities };
}
