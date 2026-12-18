/*
 * The steps every action of the garden workspace is made of. A move to another screen asks
 * first when a form has unsaved changes (the leave prompt of WorkspaceNavigation.tsx), and
 * an action on the drafts saves the open draft first. A move that leaves a page, a dialog or
 * a correction takes the steps its row of `leaveSteps` names, in that order.
 */

import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import { withListedCreator } from '@/domain/activities/gardenTimeline';
import type { LeaveMove, LeaveStep } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { leaveSteps } from '@/features/garden-workspace/utils/workspaceModel';
import { DataError } from '@/shared/errors/dataError';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

/** Asks before leaving, saves the draft first, and opens a loaded draft. */
export function useWorkspaceSteps(ws: WorkspaceState): WorkspaceSteps {
  const navigation = useWorkspaceNavigation();
  const { editor, run, clearError, setDraft, setBedToOpen, setEditorRevision, setDrafts } = ws;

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

  function leave(move: LeaveMove, then: () => void | Promise<void> = () => {}) {
    void follow(leaveSteps(move, { dialog: !!ws.action, correction: !!ws.correctionRef.current }), then);
  }

  // Takes the first of `steps`, and the rest once it is done: at once, after a question, or
  // inside the request that saves the open draft.
  function follow(steps: readonly LeaveStep[], then: () => void | Promise<void>): void | Promise<void> {
    if (steps.length === 0) return;
    const [step, ...rest] = steps;
    const next = () => follow(rest, then);
    switch (step) {
      case 'forms':
        return request(() => void next());
      case 'dialog':
        ws.send({ type: 'dialogClosed' });
        return next();
      case 'correction':
        return giveUpCorrection(next);
      case 'actualState':
        ws.send({ type: 'correctionEditorClosed' });
        return next();
      case 'saveDraft':
        return run(async () => {
          await flushDraft();
          await next();
        });
      case 'move':
        return then();
    }
  }

  // Ends the correction, after asking when it has changes, then goes on.
  function giveUpCorrection(next: () => void | Promise<void>) {
    const end = () => {
      ws.clearCorrection();
      void next();
    };
    if (ws.correctionRef.current && ws.correctionUnsaved()) ws.send({ type: 'discardAsked', run: end });
    else end();
  }

  function adoptDraft(value: GardenDraft, bedId?: string) {
    clearError();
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

  return { request, guarded, leave, flushDraft, adoptDraft };
}
