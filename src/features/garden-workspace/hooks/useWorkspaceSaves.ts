/*
 * What the screens of the garden workspace save without a dialog of their own: a seedbed
 * adjustment, a plant outcome, a bed's new name, and the draft as the editor changes it. A
 * record saved while its day is still shown is shown at once. Each save is named by what
 * it sends, so after a lost answer the same save goes again as the same request.
 */

import type { GardenDraft } from '@/domain/activities/drafts';
import type { BedRename } from '@/domain/gardens/bedRename';
import { documentOf } from '@/domain/gardens/gardenDocument';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import { sameRecord } from '@/domain/records/records';
import type { RecordWithScene } from '@/domain/records/records';
import { keptStateKey } from '@/features/actual-state/utils/shownState';
import type { WorkspaceState } from '@/features/garden-workspace/types/workspaceTypes';
import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';
import { renameBed } from '@/features/records/api/bedRenameRepository';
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

// The title of the record each plant outcome makes.
const outcomeTitles = {
  picked: 'plants.picked',
  harvested: 'plants.harvestRecord',
  dead: 'plants.deathRecord',
  finished: 'plants.finishedRecord',
} as const;

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'draftEditor'
  | 'draftListed'
  | 'recordSaved'
  | 'shownState'
  | 'shownStateRef'
  | 'isAlive'
  | 'garden'
  | 'now'
  | 'send'
  | 'sendChange'
  | 'activitiesSaved'
>;

export type WorkspaceSaves = {
  saveSeedbedAdjustment: SaveSeedbedAdjustment;
  savePlantOutcome: (layout: RecordWithScene, bedId: string, outcome: PlantOutcomeInput) => Promise<void>;
  /** Gives a bed a new name; `layout` is the latest record, as the person saw it. */
  saveBedName: (layout: RecordWithScene, rename: BedRename) => Promise<void>;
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
  const { t } = useI18n();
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
    const title = t(outcomeTitles[outcome.kind]);
    const selection = {
      ...outcome,
      notes: outcome.notes.trim(),
      groups: outcome.groups
        .map((group) => ({
          ...group,
          areas: group.areas
            .map((area) => ({ ...area, positions: [...area.positions].sort() }))
            .sort((a, b) => a.areaId.localeCompare(b.areaId)),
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
        recordSaved({ ...record, deleted: false, bedName: bedNameOf(record) });
        void refresh(stillOnTheDay ? 'todaysGarden' : 'keepDay');
      },
    });
    // Another change is being sent: nothing changed elsewhere, so this is no conflict.
    if (sent.status === 'busy') throw dataError('workspace.busy');
    if (sent.status === 'failed') throw sent.failure;
  }

  async function saveBedName(layout: RecordWithScene, rename: BedRename) {
    const dayMark = dayRead.mark();
    const sent = await sendChange({
      key: JSON.stringify(['rename bed', layout.id, layout.version, rename]),
      send: async ([requestId]) => {
        // The database renames the bed in the open draft too, so what its editor still saves goes first.
        const unsaved = await workspace.draftEditor.current?.finishSaves?.();
        if (unsaved) throw unsaved;
        const record = await renameBed(layout, rename, requestId);
        if (!isAlive()) return;
        workspace.draftEditor.current?.followRename?.(rename);
        const shown = workspace.shownStateRef.current;
        const follows = !dayRead.movedSince(dayMark) && shown.kind === 'recorded' && sameRecord(shown.record, layout);
        // The day keeps its panels: only a name on it changed.
        if (follows)
          workspace.send({ type: 'stateShown', shownState: { ...shown, record, follows: keptStateKey(shown) } });
        recordSaved({ ...record, deleted: false, bedName: bedNameOf(record) });
        void refresh(follows ? 'keepDay' : 'readDayAgain');
      },
    });
    if (sent.status === 'busy') throw dataError('workspace.busy');
    if (sent.status === 'failed') throw sent.failure;
  }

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
        draft: { ...selected, document: documentOf(current), version: current.version, missedAreas: [] },
      });
  }

  return { saveSeedbedAdjustment, savePlantOutcome, saveBedName, draftSave, draftSaved };
}

// The name of the bed a record is about, as the work lists it.
const bedNameOf = ({ bedId, scene }: RecordWithScene) => scene.beds.find((bed) => bed.id === bedId)?.name;
