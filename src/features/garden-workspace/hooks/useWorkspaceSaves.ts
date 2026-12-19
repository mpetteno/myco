/*
 * What the screens of the garden workspace save without a dialog of their own: a seedbed
 * adjustment, a plant outcome, the composters, and the draft as the editor changes it. A
 * record saved while its day is still inspected is shown at once. Each save is named by what
 * it sends, so after a lost answer the same save goes again as the same request.
 */

import { documentOf } from '@/domain/activities/gardenTimeline';
import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import type { SaveComposters } from '@/features/actual-state/types/inspectionPage';
import { saveActualComposters } from '@/features/composters/api/composterRepository';
import { describeComposterChange } from '@/features/composters/utils/composterActivity';
import type { WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { saveDraft } from '@/features/records/api/draftRepository';
import type { DraftChange } from '@/features/records/api/draftRepository';
import { recordPlantOutcome } from '@/features/records/api/recordingRepository';
import { recordSeedbedAdjustment } from '@/features/seedbed/api/recordedSeedbedRepository';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { dataError, errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { InspectionMoves } from './useInspectionMoves';
import type { WorkspaceRefresh } from './useWorkspaceRefresh';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'draftListed'
  | 'eventSaved'
  | 'fail'
  | 'inspection'
  | 'isAlive'
  | 'metadata'
  | 'openDraftSaved'
  | 'phoneInspection'
  | 'selectedDraft'
  | 'send'
  | 'sendChange'
  | 'tasksSaved'
>;

export type WorkspaceSaves = {
  saveSeedbedAdjustment: SaveSeedbedAdjustment;
  savePlantOutcome: (layout: GardenEventSnapshot, bedId: string, outcome: PlantOutcomeInput) => Promise<void>;
  saveComposters: SaveComposters;
  draftSave: GardenSession['save'];
  /** Keeps what the editor saved as the open draft. */
  draftSaved: (current: SavedGarden) => void;
};

// What the editor's autosave sends: the open draft of the garden, with no request id.
type DraftWrite = { readonly gardenId: string; readonly draft: DraftChange };

/** Saves records and the open draft. */
export function useWorkspaceSaves(
  ws: Parts,
  { showResult, dayRead }: InspectionMoves,
  { refresh }: WorkspaceRefresh,
): WorkspaceSaves {
  const { t, locale } = useI18n();
  const { metadata, inspection, sendChange, isAlive, tasksSaved, eventSaved } = ws;
  // The editor's autosave runs inside a step that saves the open draft first, so it is not a
  // change of the workspace: it has a save of its own, one at a time in the editor's queue.
  const drafts = useSave<DraftWrite, GardenDraft>({
    name: 'draft',
    requestIds: 1,
    save: ({ gardenId, draft }, [requestId]) => saveDraft(gardenId, draft, requestId),
  });

  const saveSeedbedAdjustment: SaveSeedbedAdjustment = async (details) => {
    const inspected = dayRead.mark();
    const sent = await sendChange({
      key: JSON.stringify(['seedbed adjustment', metadata.id, details]),
      send: async ([requestId]) => {
        const completed = await recordSeedbedAdjustment(metadata.id, requestId, details);
        // The same checks as the other record saves: the workspace is still open, and on the same inspection.
        if (!isAlive()) return;
        tasksSaved([completed]);
        if (!dayRead.movedSince(inspected)) showResult({ kind: 'seedbed', date: details.date, task: completed });
        void refresh('keepDay');
      },
    });
    if (sent.status === 'busy') throw dataError('workspace.busy');
    if (sent.status === 'failed') throw sent.failure;
  };

  async function savePlantOutcome(layout: GardenEventSnapshot, bedId: string, outcome: PlantOutcomeInput) {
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
    const inspected = dayRead.mark();
    const sent = await sendChange({
      key: JSON.stringify(['plant outcome', layout.id, layout.eventVersion, bedId, title, selection]),
      send: async ([requestId]) => {
        const event = await recordPlantOutcome(layout, { bedId, outcome: selection, title }, requestId);
        if (!isAlive()) return;
        const stillInspecting = !dayRead.movedSince(inspected);
        if (stillInspecting)
          ws.send({ type: 'outcomeRecorded', inspection: { kind: 'recorded', date: event.date, event } });
        eventSaved({ ...event, deleted: false, bedName: event.document.beds.find((bed) => bed.id === bedId)?.name });
        void refresh(stillInspecting ? 'todaysGarden' : 'keepDay');
      },
    });
    // Another change is being sent: nothing changed elsewhere, so this is no conflict.
    if (sent.status === 'busy') throw dataError('workspace.busy');
    if (sent.status === 'failed') throw sent.failure;
  }

  const saveComposters: SaveComposters = async (composters, change, { inBanner = false } = {}) => {
    const recorded = inspection.kind === 'recorded' ? inspection.event : undefined;
    const layout = recorded ? { id: recorded.id, version: recorded.eventVersion ?? 1 } : null;
    const date = inspection.date;
    const details = { date, ...describeComposterChange(change, t, locale) };
    const inspected = dayRead.mark();
    const sent = await sendChange({
      key: JSON.stringify(['composters', metadata.id, layout, details, composters]),
      send: async ([requestId]) => {
        const target = { gardenId: metadata.id, gardenVersion: metadata.version, layout };
        const event = await saveActualComposters(target, requestId, details, composters);
        if (!isAlive()) return;
        if (!dayRead.movedSince(inspected)) {
          showResult({ kind: 'recorded', date, event });
          const { phoneInspection } = ws;
          if (phoneInspection?.composterId && !composters.some((bin) => bin.id === phoneInspection.composterId))
            ws.send({ type: 'phoneInspectionClosed' });
        }
        eventSaved({ ...event, deleted: false });
        void refresh('keepDay');
      },
    });
    if (sent.status === 'saved') return null;
    if (sent.status === 'busy') return t('workspace.busy');
    // Each failure reaches the screen one way: the form that asked, or the banner for a drag.
    if (inBanner) ws.fail(sent.failure);
    return errorText(sent.failure, t);
  };

  const draftSave: GardenSession['save'] = async (current, document) => {
    const selected = ws.selectedDraft();
    if (!selected) throw dataError('workspace.noDrafts');
    const snapshot = documentOf(document);
    const saved = await drafts.run({
      gardenId: metadata.id,
      draft: { id: selected.id, currentVersion: current.version, title: selected.title, document: snapshot },
    });
    if (saved.status === 'busy') throw dataError('workspace.busy');
    if (saved.status === 'failed') throw saved.failure;
    const value = saved.result;
    ws.openDraftSaved(value);
    ws.draftListed(value);
    return { ...current, ...value.document, version: value.version };
  };

  function draftSaved(current: SavedGarden) {
    const selected = ws.selectedDraft();
    if (selected) ws.openDraftSaved({ ...selected, document: documentOf(current), version: current.version });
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
