/*
 * Correcting a recorded layout in the garden workspace: starting from a record, asking
 * before changes are lost, reviewing the correction in its dialog, and loading the record
 * or the open draft again. Signing out asks first too, and the browser's Back or Forward to
 * the garden's calendar gives the correction up as the menu's Calendar does.
 */

import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { loadDraft } from '@/features/records/api/draftRepository';
import { loadRecord } from '@/features/records/api/recordRepository';
import { dataError } from '@/shared/errors/dataError';
import { useWorkspaceBeforeSignOut, useWorkspaceLeaveCheck } from '@/shared/navigation/workspaceNavigationContext';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'correctionOpened'
  | 'correctionRef'
  | 'correctionUnsaved'
  | 'corrector'
  | 'draftListed'
  | 'editor'
  | 'fail'
  | 'metadata'
  | 'openDraftGone'
  | 'run'
  | 'selectedDraft'
  | 'send'
> &
  Pick<WorkspaceSteps, 'adoptDraft' | 'browserLeave' | 'guarded' | 'leave' | 'request'>;

export type CorrectionFlow = {
  /** `onStart` runs once the correction has started: after any question and the save of the open draft. */
  startCorrection: (selection: GardenInspection, onStart?: () => void) => void;
  reviewCorrection: () => void;
  /** Loads the corrected record, or the open draft, again. */
  reloadDraft: () => Promise<void>;
};

/** Corrects recorded layouts. */
export function useCorrectionFlow(ws: Parts): CorrectionFlow {
  const { metadata, correctionRef, corrector, editor, request, run, guarded, correctionUnsaved } = ws;
  const { correctionOpened, send } = ws;

  useWorkspaceBeforeSignOut(async () => {
    if (correctionRef.current) {
      const problem = await corrector.current?.beforeLeaving();
      if (problem) return problem;
      if (correctionUnsaved()) return dataError('timeline.discardHelp');
    }
    return (await editor.current?.beforeLeaving()) ?? null;
  });

  // The browser's move to this garden's calendar waits while a changed correction is asked about.
  useWorkspaceLeaveCheck((to, go) => {
    if (to.screen !== 'calendar' || to.gardenId !== metadata.id || !correctionRef.current) return true;
    return ws.browserLeave('browserCalendar', go);
  });

  // Runs `next` once a correction with changes has been given up, or at once when there is none.
  function leaveCorrection(next: () => void) {
    request(() => {
      if (correctionRef.current && correctionUnsaved()) send({ type: 'discardAsked', run: next });
      else next();
    });
  }

  function startCorrection(selection: GardenInspection, onStart?: () => void) {
    if (selection.kind !== 'recorded') return;
    guarded(async () => {
      const { record } = selection;
      onStart?.();
      correctionOpened(record);
      send({ type: 'correctionStarted', inspection: selection });
    });
  }

  function reviewCorrection() {
    request(
      () =>
        void run(async () => {
          const problem = await corrector.current?.beforeLeaving();
          if (problem) throw problem;
          const record = correctionRef.current?.record;
          const current = corrector.current?.getCurrent();
          if (record && current)
            send({
              type: 'dialogOpened',
              action: { kind: 'correct', garden: current, date: record.date, title: record.title, notes: record.notes },
            });
        }),
    );
  }

  async function reloadDraft() {
    if (correctionRef.current) {
      leaveCorrection(() => {
        const old = correctionRef.current;
        if (!old) return;
        void run(async () => {
          const record = await loadRecord(metadata.id, old.record.id);
          correctionOpened(record);
        });
      });
      return;
    }
    const draft = ws.selectedDraft();
    if (draft)
      await run(async () => {
        const value = await loadDraft(draft.id);
        if (!value.closedAt) {
          ws.adoptDraft(value);
          return;
        }
        ws.openDraftGone();
        send({ type: 'draftClosedElsewhere' });
        ws.draftListed(value);
        ws.fail(dataError('workspace.draftReopenRequired'));
      });
  }

  return { startCorrection, reviewCorrection, reloadDraft };
}
