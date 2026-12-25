/*
 * Correcting a recorded layout in the garden workspace: starting from a record, asking
 * before changes are lost, reviewing the correction in its dialog, and loading the record
 * or the open draft again. Signing out asks first too, and the browser's Back or Forward to
 * the garden's calendar gives the correction up as the menu's Calendar does.
 */

import { correctedWords } from '@/domain/records/composterChange';
import type { GardenCorrection, ShownState } from '@/features/actual-state/utils/shownState';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { loadDraft } from '@/features/records/api/draftRepository';
import { loadRecord } from '@/features/records/api/recordRepository';
import { dataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceBeforeSignOut, useWorkspaceLeaveCheck } from '@/shared/navigation/workspaceNavigationContext';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'now'
  | 'correctionUnsaved'
  | 'correctionEditor'
  | 'draftListed'
  | 'draftEditor'
  | 'showFailure'
  | 'garden'
  | 'runExclusive'
  | 'send'
> &
  Pick<WorkspaceSteps, 'adoptDraft' | 'browserLeave' | 'saveDraftThen' | 'leave' | 'whenLeaveAllowed'>;

export type CorrectionFlow = {
  /** `onStart` runs once the correction has started: after any question and the save of the open draft. */
  startCorrection: (selection: ShownState, onStart?: () => void) => void;
  reviewCorrection: () => void;
  /** Loads the corrected record, or the open draft, again. */
  reloadEditor: () => Promise<void>;
};

/** Corrects recorded layouts. */
export function useCorrectionFlow(workspace: Parts): CorrectionFlow {
  const {
    garden,
    now,
    correctionEditor,
    draftEditor,
    whenLeaveAllowed,
    runExclusive,
    saveDraftThen,
    correctionUnsaved,
  } = workspace;
  const { send } = workspace;
  const { t, locale } = useI18n();

  useWorkspaceBeforeSignOut(async () => {
    if (now().correction) {
      const problem = await correctionEditor.current?.beforeLeaving();
      if (problem) return problem;
      if (correctionUnsaved()) return dataError('workspace.discardHelp');
    }
    return (await draftEditor.current?.beforeLeaving()) ?? null;
  });

  // The browser's move to this garden's calendar waits while a changed correction is asked about.
  useWorkspaceLeaveCheck((to, go) => {
    if (to.screen !== 'calendar' || to.gardenId !== garden.id || !now().correction) return true;
    return workspace.browserLeave('browserCalendar', go);
  });

  // Runs `next` once a correction with changes has been given up, or at once when there is none.
  function leaveCorrection(next: () => void) {
    whenLeaveAllowed(() => {
      if (now().correction && correctionUnsaved()) send({ type: 'discardAsked', run: next });
      else next();
    });
  }

  function startCorrection(selection: ShownState, onStart?: () => void) {
    if (selection.kind !== 'recorded') return;
    saveDraftThen(async () => {
      const { record } = selection;
      onStart?.();
      send({ type: 'correctionOpened', correction: newCorrection(record) });
      send({ type: 'correctionStarted', shownState: selection });
    });
  }

  function reviewCorrection() {
    whenLeaveAllowed(
      () =>
        void runExclusive(async () => {
          const problem = await correctionEditor.current?.beforeLeaving();
          if (problem) throw problem;
          const record = now().correction?.record;
          const current = correctionEditor.current?.lastSavedGarden();
          if (record && current)
            send({
              type: 'dialogOpened',
              action: {
                kind: 'correct',
                garden: current,
                date: record.date,
                ...correctedWords(record, current.composters ?? [], { t, locale }),
              },
            });
        }),
    );
  }

  async function reloadEditor() {
    if (now().correction) {
      leaveCorrection(() => {
        const old = now().correction;
        if (!old) return;
        void runExclusive(async () => {
          const record = await loadRecord(garden.id, old.record.id);
          send({ type: 'correctionOpened', correction: newCorrection(record) });
        });
      });
      return;
    }
    const draft = now().openDraft?.saved;
    if (draft)
      await runExclusive(async () => {
        const value = await loadDraft(draft.id);
        if (!value.closedAt) {
          workspace.adoptDraft(value);
          return;
        }
        send({ type: 'openDraftGone' });
        send({ type: 'draftClosedElsewhere' });
        workspace.draftListed(value);
        workspace.showFailure(dataError('draft.reopenRequired'));
      });
  }

  return { startCorrection, reviewCorrection, reloadEditor };
}

// A correction of `record`, under a key of its own, so its editor starts afresh.
function newCorrection(record: GardenCorrection['record']): GardenCorrection {
  return { key: `${record.id}:${record.version}:${crypto.randomUUID()}`, record };
}
