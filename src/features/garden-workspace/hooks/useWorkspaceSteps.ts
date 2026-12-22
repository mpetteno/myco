/*
 * The steps every action of the garden workspace is made of. A move to another screen asks
 * first when a form has unsaved changes (the leave prompt of WorkspaceNavigation.tsx), and
 * an action on the drafts saves the open draft first. A move that leaves a page, a dialog or
 * a correction takes the steps its row of `leaveSteps` names, in that order.
 */

import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { LeaveMove, LeaveStep } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { leaveSteps } from '@/features/garden-workspace/utils/workspaceModel';
import { DataError } from '@/shared/errors/dataError';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'action'
  | 'clearCorrection'
  | 'clearError'
  | 'correctionRef'
  | 'correctionUnsaved'
  | 'draftListed'
  | 'draftOpened'
  | 'editor'
  | 'reportUnopenedDraft'
  | 'restoreDone'
  | 'run'
  | 'send'
>;

/** Asks before leaving, saves the draft first, and opens a loaded draft. */
export function useWorkspaceSteps(ws: Parts): WorkspaceSteps {
  const navigation = useWorkspaceNavigation();
  const { editor, run, clearError } = ws;

  // A failed save of the open draft stops what asked as a refusal, in the save's own words,
  // whatever made it fail: a dialog that offers a reload on a conflict would save the draft
  // again and fail the same way.
  async function flushDraft() {
    const problem = await editor.current?.beforeLeaving();
    if (problem)
      throw new DataError('refused', { messageKey: problem.messageKey, values: problem.values, cause: problem });
    return editor.current?.getCurrent();
  }

  function request(operation: () => void) {
    navigation.request(operation);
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

  function browserLeave(move: LeaveMove, go: () => void): boolean {
    let checking = true;
    let passed = false;
    leave(move, () => {
      if (checking) passed = true;
      else go();
    });
    checking = false;
    return passed;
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
    ws.restoreDone();
    ws.reportUnopenedDraft();
    ws.draftOpened(value, bedId);
    ws.draftListed(value);
  }

  return { request, guarded, leave, browserLeave, flushDraft, adoptDraft };
}
