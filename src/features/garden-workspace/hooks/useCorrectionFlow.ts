/*
 * Correcting a recorded layout in the garden workspace: starting from a record, asking
 * before changes are lost, reviewing the correction in its dialog, and loading the record
 * or the open draft again. Signing out asks first too.
 */

import { withListedCreator } from '@/domain/activities/gardenTimeline';
import { loadDraft } from '@/features/actual-state/api/draftRepository';
import { loadGardenEvent } from '@/features/actual-state/api/historyRepository';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { GardenStorageError } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceBeforeSignOut } from '@/shared/navigation/workspaceNavigationContext';

export type CorrectionFlow = {
  /** Runs `next` once a correction with changes has been given up, or at once when there is none. */
  leaveCorrection: (next: () => void) => void;
  /** `onStart` runs once the correction has started: after any question and the save of the open draft. */
  startCorrection: (selection: GardenInspection, onStart?: () => void) => void;
  reviewCorrection: () => void;
  /** Loads the corrected record, or the open draft, again. */
  reloadDraft: () => Promise<void>;
};

/** Corrects recorded layouts. */
export function useCorrectionFlow(ws: Workspace): CorrectionFlow {
  const { t } = useI18n();
  const { metadata, correctionRef, corrector, editor, request, run, guarded, correctionUnsaved } = ws;
  const { setCorrection, restartCorrection } = ws;

  useWorkspaceBeforeSignOut(async () => {
    if (correctionRef.current) {
      const problem = await corrector.current?.beforeLeaving();
      if (problem) return problem;
      if (correctionUnsaved()) return t('timeline.discardHelp');
    }
    return (await editor.current?.beforeLeaving()) ?? null;
  });

  function leaveCorrection(next: () => void) {
    request(() => {
      if (correctionRef.current && correctionUnsaved()) ws.setDiscard({ run: next });
      else next();
    });
  }

  function startCorrection(selection: GardenInspection, onStart?: () => void) {
    if (selection.kind !== 'recorded') return;
    guarded(async () => {
      const { event } = selection;
      onStart?.();
      restartCorrection();
      ws.setInspection(selection);
      ws.setActivityReturn(undefined);
      setCorrection({ key: `${event.id}:${event.eventVersion}:${crypto.randomUUID()}`, event });
      ws.setPage('drafts');
    });
  }

  function reviewCorrection() {
    request(
      () =>
        void run(async () => {
          const problem = await corrector.current?.beforeLeaving();
          if (problem) throw new GardenStorageError(problem);
          const event = correctionRef.current?.event;
          const current = corrector.current?.getCurrent();
          if (event && current)
            ws.setAction({
              kind: 'correct',
              garden: current,
              date: event.date,
              title: event.title,
              notes: event.notes,
            });
        }),
    );
  }

  async function reloadDraft() {
    if (correctionRef.current) {
      leaveCorrection(() => {
        const old = correctionRef.current!;
        void run(async () => {
          const event = await loadGardenEvent(metadata.id, old.event.id);
          restartCorrection();
          setCorrection({ key: `${event.id}:${event.eventVersion}:${crypto.randomUUID()}`, event });
        });
      });
    } else if (ws.selectedDraft())
      await run(async () => {
        const value = await loadDraft(ws.selectedDraft()!.id);
        if (!value.closedAt) {
          ws.adoptDraft(value);
          return;
        }
        ws.setSelectedDraft(undefined);
        ws.setDraft(undefined);
        ws.setBedToOpen(undefined);
        ws.setChooserOpen(true);
        ws.setDrafts((previous) =>
          previous.map((item) => (item.id === value.id ? withListedCreator(value, item) : item)),
        );
        ws.setError(t('workspace.draftReopenRequired'));
      });
  }

  return { leaveCorrection, startCorrection, reviewCorrection, reloadDraft };
}
