/*
 * What the screens of the garden workspace save without a dialog of their own: a seedbed
 * adjustment, a plant outcome, the composters, and the draft as the editor changes it. A
 * record saved while its day is still shown is shown at once. Each save is named by what
 * it sends, so after a lost answer the same save goes again as the same request.
 */

import type { GardenDraft } from '@/domain/activities/drafts';
import { documentOf } from '@/domain/gardens/gardenDocument';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { describeComposterChange } from '@/domain/records/composterChange';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import type { RecordWithScene } from '@/domain/records/records';
import type { SaveComposters } from '@/features/actual-state/types/actualStatePage';
import { saveComposters } from '@/features/composters/api/composterRepository';
import type { WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';
import { saveDraft } from '@/features/records/api/draftRepository';
import type { DraftChange } from '@/features/records/api/draftRepository';
import { recordPlantOutcome } from '@/features/records/api/recordingRepository';
import { recordSeedbedAdjustment } from '@/features/seedbed/api/recordedSeedbedRepository';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { dataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { ActualStateMoves } from './useActualStateMoves';
import type { WorkspaceRefresh } from './useWorkspaceRefresh';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'draftListed'
  | 'recordSaved'
  | 'showFailure'
  | 'shownState'
  | 'isAlive'
  | 'garden'
  | 'phoneFocus'
  | 'now'
  | 'send'
  | 'sendChange'
  | 'activitiesSaved'
>;

export type WorkspaceSaves = {
  saveSeedbedAdjustment: SaveSeedbedAdjustment;
  savePlantOutcome: (layout: RecordWithScene, bedId: string, outcome: PlantOutcomeInput) => Promise<void>;
  saveComposters: SaveComposters;
  draftSave: GardenEditorHost['save'];
  /** Keeps what the editor saved as the open draft. */
  draftSaved: (current: SavedGarden) => void;
};

// What the editor's autosave sends: the open draft of the garden, with no request id.
type DraftWrite = { readonly gardenId: string; readonly draft: DraftChange };

/** Saves records and the open draft. */
export function useWorkspaceSaves(
  workspace: Parts,
  { showResult, dayRead }: ActualStateMoves,
  { refresh }: WorkspaceRefresh,
): WorkspaceSaves {
  const { t, locale } = useI18n();
  const { garden, shownState, sendChange, isAlive, activitiesSaved, recordSaved } = workspace;
  // The editor's autosave runs inside a step that saves the open draft first, so it is not a
  // change of the workspace: it has a save of its own, one at a time in the editor's queue.
  const drafts = useSave<DraftWrite, GardenDraft>({
    name: 'draft',
    requestIds: 1,
    save: ({ gardenId, draft }, [requestId]) => saveDraft(gardenId, draft, requestId),
  });

  const saveSeedbedAdjustment: SaveSeedbedAdjustment = async (details) => {
    const dayMark = dayRead.mark();
    const sent = await sendChange({
      key: JSON.stringify(['seedbed adjustment', garden.id, details]),
      send: async ([requestId]) => {
        const completed = await recordSeedbedAdjustment(garden.id, requestId, details);
        // The same checks as the other record saves: the workspace is still open, and on the same state shown.
        if (!isAlive()) return;
        activitiesSaved([completed]);
        if (!dayRead.movedSince(dayMark)) showResult({ kind: 'seedbed', date: details.date, activity: completed });
        void refresh('keepDay');
      },
    });
    if (sent.status === 'busy') throw dataError('workspace.busy');
    if (sent.status === 'failed') throw sent.failure;
  };

  async function savePlantOutcome(layout: RecordWithScene, bedId: string, outcome: PlantOutcomeInput) {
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
    // Outcomes are recorded from today's garden, which stays on screen: the record may be of an earlier day.
    const { date } = shownState;
    const dayMark = dayRead.mark();
    const sent = await sendChange({
      key: JSON.stringify(['plant outcome', layout.id, layout.version, bedId, title, selection]),
      send: async ([requestId]) => {
        const record = await recordPlantOutcome(layout, { bedId, outcome: selection, title }, requestId);
        if (!isAlive()) return;
        const stillOnTheDay = !dayRead.movedSince(dayMark);
        if (stillOnTheDay) workspace.send({ type: 'outcomeRecorded', shownState: { kind: 'recorded', date, record } });
        recordSaved({ ...record, deleted: false, bedName: record.scene.beds.find((bed) => bed.id === bedId)?.name });
        void refresh(stillOnTheDay ? 'todaysGarden' : 'keepDay');
      },
    });
    // Another change is being sent: nothing changed elsewhere, so this is no conflict.
    if (sent.status === 'busy') throw dataError('workspace.busy');
    if (sent.status === 'failed') throw sent.failure;
  }

  const sendComposters: SaveComposters = async (composters, change, { inBanner = false, savedId } = {}) => {
    const recorded = shownState.kind === 'recorded' ? shownState.record : undefined;
    const layout = recorded ? { id: recorded.id, version: recorded.version } : null;
    const date = shownState.date;
    const details = { date, ...describeComposterChange(change, { t, locale }) };
    const dayMark = dayRead.mark();
    const sent = await sendChange({
      key: JSON.stringify(['composters', garden.id, layout, details, composters]),
      send: async ([requestId]) => {
        const target = { gardenId: garden.id, gardenVersion: garden.version, layout };
        const record = await saveComposters(target, requestId, details, composters);
        if (!isAlive()) return;
        if (!dayRead.movedSince(dayMark)) {
          showResult({ kind: 'recorded', date, record, savedComposterId: savedId });
          const { phoneFocus } = workspace;
          if (phoneFocus?.composterId && !composters.some((composter) => composter.id === phoneFocus.composterId))
            workspace.send({ type: 'phoneFocusClosed' });
        }
        recordSaved({ ...record, deleted: false });
        void refresh('keepDay');
      },
    });
    if (sent.status === 'saved') return null;
    if (sent.status === 'busy') return dataError('workspace.busy');
    // Each failure reaches the screen one way: the form that asked, or the banner for a drag.
    if (inBanner) workspace.showFailure(sent.failure);
    return sent.failure;
  };

  const draftSave: GardenEditorHost['save'] = async (current, document) => {
    const selected = workspace.now().openDraft?.saved;
    if (!selected) throw dataError('draft.none');
    const snapshot = documentOf(document);
    const saved = await drafts.run({
      gardenId: garden.id,
      draft: { id: selected.id, currentVersion: current.version, title: selected.title, document: snapshot },
    });
    if (saved.status === 'busy') throw dataError('workspace.busy');
    if (saved.status === 'failed') throw saved.failure;
    const value = saved.result;
    workspace.send({ type: 'openDraftSaved', draft: value });
    workspace.draftListed(value);
    return { ...current, ...value.document, version: value.version };
  };

  function draftSaved(current: SavedGarden) {
    const selected = workspace.now().openDraft?.saved;
    if (selected)
      workspace.send({
        type: 'openDraftSaved',
        draft: { ...selected, document: documentOf(current), version: current.version },
      });
  }

  return { saveSeedbedAdjustment, savePlantOutcome, saveComposters: sendComposters, draftSave, draftSaved };
}

// The title of a plant outcome record: a death, a picking, or a harvest.
function outcomeTitleKey(
  kind: PlantOutcomeInput['kind'],
): 'plants.deathRecord' | 'plants.picked' | 'plants.harvestRecord' {
  if (kind === 'dead') return 'plants.deathRecord';
  return kind === 'picked' ? 'plants.picked' : 'plants.harvestRecord';
}
