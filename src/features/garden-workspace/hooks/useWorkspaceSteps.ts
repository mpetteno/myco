/*
 * The steps every action of the garden workspace is made of. A move to another screen asks
 * first when a form has unsaved changes (the leave prompt of WorkspaceNavigation.tsx), and
 * an action on the drafts saves the open draft first.
 */

import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import { withListedCreator } from '@/domain/activities/gardenTimeline';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { DataError } from '@/shared/errors/dataError';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

/** Asks before leaving, saves the draft first, and opens a loaded draft. */
export function useWorkspaceSteps(ws: WorkspaceState): WorkspaceSteps {
  const navigation = useWorkspaceNavigation();
  const { editor, run, setError, setDraft, setBedToOpen, setEditorRevision, setDrafts } = ws;

  async function flushDraft() {
    const problem = await editor.current?.beforeLeaving();
    if (problem) throw new DataError('refused', { text: problem });
    return editor.current?.getCurrent();
  }

  function request(operation: () => void) {
    if (navigation) navigation.request(operation);
    else operation();
  }

  function guarded(operation: () => Promise<void>) {
    request(
      () =>
        void run(async () => {
          await flushDraft();
          await operation();
        }),
    );
  }

  function adoptDraft(value: GardenDraft, bedId?: string) {
    setError('');
    // Any draft opened replaces the one the tab remembered.
    ws.setRestoreDraftId(undefined);
    ws.reportUnopenedDraft();
    ws.setSelectedDraft(value);
    setDraft(value);
    setBedToOpen(bedId && value.document.beds.some((bed) => bed.id === bedId) ? { id: bedId } : undefined);
    setEditorRevision((previous) => previous + 1);
    setDrafts((previous) => [
      ...previous.filter((item) => item.id !== value.id),
      withListedCreator(
        value,
        previous.find((item) => item.id === value.id),
      ),
    ]);
  }

  return { request, guarded, flushDraft, adoptDraft };
}
