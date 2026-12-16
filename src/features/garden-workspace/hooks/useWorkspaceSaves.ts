/*
 * What the screens of the garden workspace save without a dialog of their own: a seedbed
 * adjustment, a plant outcome, the composters, and the draft as the editor changes it. A
 * record saved while its day is still inspected is shown at once.
 */

import { documentOf, withListedCreator } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import { saveDraft } from '@/features/actual-state/api/draftRepository';
import { timelineError } from '@/features/actual-state/api/timelineErrors';
import { recordPlantOutcome } from '@/features/actual-state/api/timelineRepository';
import type { SaveComposters } from '@/features/actual-state/types/inspectionPage';
import { saveActualComposters } from '@/features/composters/api/composterRepository';
import { describeComposterChange } from '@/features/composters/utils/composterActivity';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { recordSeedbedAdjustment } from '@/features/seedbed/api/recordedSeedbedRepository';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { storageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { InspectionMoves } from './useInspectionMoves';
import type { WorkspaceRefresh } from './useWorkspaceRefresh';

export type WorkspaceSaves = {
  saveSeedbedAdjustment: SaveSeedbedAdjustment;
  savePlantOutcome: (layout: GardenEventSnapshot, bedId: string, outcome: PlantOutcomeInput) => Promise<void>;
  saveComposters: SaveComposters;
  draftSave: GardenSession['save'];
  /** Keeps what the editor saved as the open draft. */
  draftSaved: (current: SavedGarden) => void;
};

/** Saves records and the open draft. */
export function useWorkspaceSaves(
  ws: Workspace,
  { showResult }: InspectionMoves,
  { refresh }: WorkspaceRefresh,
): WorkspaceSaves {
  // The React Compiler cannot compile this: a condition inside `try`.
  'use no memo';
  const { t, locale } = useI18n();
  const { metadata, inspection, run, token, forgetToken, isAlive, setTasks, setEvents } = ws;

  const saveSeedbedAdjustment: SaveSeedbedAdjustment = async (requestId, details) => {
    const inspected = ws.inspectionRequest();
    const completed = await recordSeedbedAdjustment(metadata.id, requestId, details);
    // The same checks as the other record saves: the workspace is still open, and on the same inspection.
    if (!isAlive()) return;
    setTasks((previous) => [...previous.filter((item) => item.id !== completed.id), completed]);
    if (inspected === ws.inspectionRequest()) showResult({ kind: 'seedbed', date: details.date, task: completed });
    void refresh({ updateInspection: false });
  };

  async function savePlantOutcome(layout: GardenEventSnapshot, bedId: string, outcome: PlantOutcomeInput) {
    // Another request is running: nothing changed elsewhere, so this is no conflict.
    if (ws.isBusy()) throw storageError('workspace.busy');
    const title = t(outcomeTitleKey(outcome.kind));
    const selection = {
      ...outcome,
      notes: outcome.notes.trim(),
      groups: outcome.groups
        .map((group) => ({
          ...group,
          positions: [...group.positions].sort(),
        }))
        .sort((a, b) => a.cropKey.localeCompare(b.cropKey)),
    };
    const key = JSON.stringify(['plant-outcome', layout.id, layout.eventVersion, bedId, title, selection]);
    const inspected = ws.inspectionRequest();
    let failure: unknown;
    await run(async () => {
      try {
        const event = await recordPlantOutcome(layout, { bedId, outcome: selection, title }, token(key));
        forgetToken(key);
        if (!isAlive()) return;
        const stillInspecting = inspected === ws.inspectionRequest();
        if (stillInspecting) {
          ws.setInspection({ kind: 'recorded', date: event.date, event });
          ws.setActivityReturn(undefined);
        }
        setEvents((previous) => [
          ...previous.filter((item) => item.id !== event.id),
          {
            ...event,
            deleted: false,
            bedName: event.document.beds.find((bed) => bed.id === bedId)?.name,
          },
        ]);
        void refresh({ updateInspection: stillInspecting, inspectCurrentLayout: true });
      } catch (problem) {
        failure = problem;
      }
    });
    if (failure) throw failure;
  }

  const saveComposters: SaveComposters = async (composters, change, { inBanner = false } = {}) => {
    const recorded = inspection.kind === 'recorded' ? inspection.event : undefined;
    const layout = recorded ? { id: recorded.id, version: recorded.eventVersion ?? 1 } : null;
    const date = inspection.date;
    const details = { date, ...describeComposterChange(change, t, locale) };
    const key = JSON.stringify(['composters', layout, details, composters]);
    const inspected = ws.inspectionRequest();
    // Stays when run skips the save because another request is running.
    let problem: string | null = t('workspace.busy');
    await run(async () => {
      try {
        const target = { gardenId: metadata.id, gardenVersion: metadata.version, layout };
        const event = await saveActualComposters(target, token(key), details, composters);
        forgetToken(key);
        if (!isAlive()) return;
        if (inspected === ws.inspectionRequest()) {
          showResult({ kind: 'recorded', date, event });
          const { phoneInspection } = ws;
          if (phoneInspection?.composterId && !composters.some((bin) => bin.id === phoneInspection.composterId))
            ws.setPhoneInspection(undefined);
        }
        setEvents((previous) => [...previous.filter((item) => item.id !== event.id), { ...event, deleted: false }]);
        void refresh({ updateInspection: false });
        problem = null;
      } catch (error) {
        problem = storageErrorText(timelineError(error), t);
        // Each failure reaches the screen one way: the form that asked, or the banner for a drag.
        if (inBanner) throw error;
      }
    });
    return problem;
  };

  const draftSave: GardenSession['save'] = async (current, document) => {
    const selected = ws.selectedDraft();
    if (!selected) throw storageError('workspace.noDrafts');
    const snapshot = documentOf(document);
    const key = JSON.stringify(['save', selected.id, current.version, snapshot]);
    const value = await saveDraft(
      metadata.id,
      { id: selected.id, currentVersion: current.version, title: selected.title, document: snapshot },
      token(key),
    );
    forgetToken(key);
    ws.setSelectedDraft(value);
    ws.setDrafts((previous) => previous.map((item) => (item.id === value.id ? withListedCreator(value, item) : item)));
    return { ...current, ...value.document, version: value.version };
  };

  function draftSaved(current: SavedGarden) {
    const selected = ws.selectedDraft();
    if (selected) ws.setSelectedDraft({ ...selected, document: documentOf(current), version: current.version });
  }

  return { saveSeedbedAdjustment, savePlantOutcome, saveComposters, draftSave, draftSaved };
}

// The title of a plant outcome record: a death, a picking, or a harvest.
function outcomeTitleKey(
  kind: PlantOutcomeInput['kind'],
): 'plants.deathRecord' | 'plants.picked' | 'plants.harvestRecord' {
  if (kind === 'dead') return 'plants.deathRecord';
  return kind === 'picked' ? 'plants.picked' : 'plants.harvestRecord';
}
