/*
 * What Actual state is showing: no record yet, a record, a planned activity, or completed work
 * that left no record (seedbed work, or work that changed no layout). The key changes with the
 * version of the record or activity, so a view keyed by it starts afresh after a correction. A
 * record read as its day is the latest by then, and newer work read in the background shows the
 * day's latest record in its place, under the key of the older one: its panels and selection
 * stay until the record shown changes version.
 * See docs/actual-state.md, "Recorded state by date".
 */

import type { Activity } from '@/domain/activities/activities';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import type { RecordWithScene } from '@/domain/records/records';
import type { TranslationKey } from '@/shared/i18n/i18n';

export type BedFocus = Pick<Bed, 'id' | 'name'>;

export type ShownState =
  | { kind: 'empty'; date: string }
  | {
      kind: 'recorded';
      date: string;
      record: RecordWithScene;
      activity?: Activity;
      /** Read as its day: the latest record by then, which a newer record of the day replaces. */
      latestOfDay?: true;
      /** The key of the state this record took the place of in the background, which it keeps (see `keptStateKey`). */
      follows?: string;
    }
  | { kind: 'seedbed'; date: string; activity: Activity }
  | { kind: 'work'; date: string; activity: Activity }
  | { kind: 'planned'; date: string; activity: Activity };

export type GardenCorrection = { key: string; record: RecordWithScene; activity?: Activity };

/** The garden a shown state draws: a record's, or the plan's for planned work in the garden. */
export function shownScene(shownState: ShownState): GardenDocument | undefined {
  if (shownState.kind === 'recorded') return shownState.record.scene;
  if (shownState.kind === 'planned' && !plannedSowing(shownState)) return shownState.activity.plannedSnapshot;
  return undefined;
}

/** The garden as a whole day left it, and not one of the day's records or activities on its own. */
export function isWholeDay(shownState: ShownState): boolean {
  return shownState.kind === 'recorded' && !!shownState.latestOfDay;
}

/** Why a shown state draws nothing: the bed asked for is not in its garden, or it has no garden. */
export function missingMessage(shownState: ShownState, scene: GardenDocument | undefined): TranslationKey {
  if (scene) return 'editor.missingBedHistory';
  return shownState.kind === 'planned' ? 'workspace.planSourceMissing' : 'workspace.noState';
}

/** A planned seedbed sowing: planned work with no garden to draw, shown as its seedbed lines. */
export function plannedSowing(shownState: ShownState): Activity | undefined {
  const sowing = shownState.kind === 'planned' && shownState.activity.activityType === 'seedbed_sowing';
  return sowing ? shownState.activity : undefined;
}

/** Work shown in words, with no garden to draw: done without changing it, or planned without a draft. */
export function workInWords(shownState: ShownState): Activity | undefined {
  if (shownState.kind === 'work') return shownState.activity;
  if (shownState.kind !== 'planned' || plannedSowing(shownState) || shownState.activity.plannedSnapshot)
    return undefined;
  return shownState.activity;
}

/** The completed activity a shown state is of, which can be undone. */
export function undoable(shownState: ShownState): Activity | undefined {
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  return activity?.status === 'completed' ? activity : undefined;
}

/** The planned or cancelled activity a shown state is of, which can be deleted. */
export function deletable(shownState: ShownState): Activity | undefined {
  return shownState.kind === 'planned' && shownState.activity.status !== 'completed' ? shownState.activity : undefined;
}

/** What the page starts afresh on: the record or activity shown, or the key of the state a record took the place of. */
export function keptStateKey(shownState: ShownState): string {
  return shownState.kind === 'recorded' && shownState.follows ? shownState.follows : shownStateKey(shownState);
}

export function shownStateKey(shownState: ShownState): string {
  if (shownState.kind === 'recorded') return `${shownState.record.id}:${shownState.record.version}`;
  if (shownState.kind === 'planned' || shownState.kind === 'seedbed' || shownState.kind === 'work')
    return `${shownState.activity.id}:${shownState.activity.version}`;
  return 'empty';
}
