/*
 * Correcting a recorded layout in the garden workspace: starting from a record, asking
 * before changes are lost, reviewing the correction in its dialog, and loading the record
 * or the open draft again. Signing out asks first too, and the browser's Back or Forward to
 * the garden's calendar gives the correction up as the menu's Calendar does.
 */

import { withListedCreator } from '@/domain/activities/gardenTimeline';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { loadDraft } from '@/features/records/api/draftRepository';
import { loadRecord } from '@/features/records/api/recordRepository';
import { DataError, dataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceBeforeSignOut, useWorkspaceLeaveCheck } from '@/shared/navigation/workspaceNavigationContext';

export type CorrectionFlow = {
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
  const { setCorrection, restartCorrection, send } = ws;

  useWorkspaceBeforeSignOut(async () => {
    if (correctionRef.current) {
      const problem = await corrector.current?.beforeLeaving();
      if (problem) return problem;
      if (correctionUnsaved()) return t('timeline.discardHelp');
    }
    return (await editor.current?.beforeLeaving()) ?? null;
  });

  // The browser's move to this garden's calendar waits while a changed correction is asked about.
  useWorkspaceLeaveCheck((to, go) => {
    if (to.screen !== 'calendar' || to.gardenId !== metadata.id || !correctionRef.current) return true;
    let checking = true;
    let passed = false;
    ws.leave('browserCalendar', () => {
      if (checking) passed = true;
      else go();
    });
    checking = false;
    return passed;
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
      const { event } = selection;
      onStart?.();
      restartCorrection();
      setCorrection({ key: `${event.id}:${event.eventVersion}:${crypto.randomUUID()}`, event });
      send({ type: 'correctionStarted', inspection: selection });
    });
  }

  function reviewCorrection() {
    request(
      () =>
        void run(async () => {
          const problem = await corrector.current?.beforeLeaving();
          if (problem) throw new DataError('refused', { text: problem });
          const event = correctionRef.current?.event;
          const current = corrector.current?.getCurrent();
          if (event && current)
            send({
              type: 'dialogOpened',
              action: { kind: 'correct', garden: current, date: event.date, title: event.title, notes: event.notes },
            });
        }),
    );
  }

  async function reloadDraft() {
    if (correctionRef.current) {
      leaveCorrection(() => {
        const old = correctionRef.current!;
        void run(async () => {
          const event = await loadRecord(metadata.id, old.event.id);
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
        send({ type: 'draftClosedElsewhere' });
        ws.setDrafts((previous) =>
          previous.map((item) => (item.id === value.id ? withListedCreator(value, item) : item)),
        );
        ws.fail(dataError('workspace.draftReopenRequired'));
      });
  }

  return { startCorrection, reviewCorrection, reloadDraft };
}
