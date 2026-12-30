/*
 * The bed editor's editing core, as one reducer of named events: the plan with its Undo history,
 * the plan the garden last took, the selected area, the area showing resize handles, why the last
 * action was refused, and the bed size on each side of a resize. Each operation is one event and
 * makes the resets it needs: selecting another area hides the handles, Undo and Redo keep a
 * selection whose area is still there, replacing the plan from the bed forgets its history. Every
 * plan it makes has its areas in the order of the drawing, which numbers them. A
 * plan with the same JSON text as the present one adds no step, and one with the saved plan's
 * text is the saved plan itself; Undo and Redo move the history's own plans, so the present plan
 * is unsaved exactly when it is not the one saved. An event that changes nothing gives the same
 * state back.
 * See docs/areas.md, "Editor".
 */

import { planInPlace } from '@/domain/layout/areaOrder';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { SizeCm } from '@/domain/layout/garden';
import { withStandingPlants } from '@/domain/layout/standingPlants';
import type { DataError } from '@/shared/errors/dataError';
import { sameData } from '@/shared/types/sameData';
import { recorded, redone, startHistory, undone } from '@/shared/undo/undoHistory';
import type { UndoHistory } from '@/shared/undo/undoHistory';

/** The plan being edited, its history, the selection and the last action's problem. */
export type BedPlanState = {
  readonly history: UndoHistory<AreaPlan>;
  /** The plan the garden last took: the one opened, or one of the history. */
  readonly saved: AreaPlan;
  readonly selectedId: string | null;
  /** The area showing resize handles. */
  readonly resizingId: string | null;
  /** Why the last action was refused, or null. */
  readonly error: DataError | null;
  /** The size of the bed, which says how its areas are numbered. */
  readonly bed: SizeCm;
  /** The bed size on each side of a resize, for the plans Undo and Redo can still reach. */
  readonly sizes: ReadonlyMap<AreaPlan, SizeCm>;
};

const historyDirections = ['undo', 'redo'] as const;

/** One step of the history: Undo, or Redo. */
export type HistoryDirection = (typeof historyDirections)[number];

/** One thing done to the plan or its selection. */
export type BedPlanEvent =
  | { readonly type: 'planChanged'; readonly plan: AreaPlan }
  // With `replantedIn`, the size of the bed, the plants standing follow a changed planting.
  | {
      readonly type: 'areaUpdated';
      readonly id: string;
      readonly values: Partial<PlanArea>;
      readonly replantedIn?: SizeCm;
    }
  | { readonly type: 'areaReplaced'; readonly id: string; readonly area: PlanArea; readonly replantedIn?: SizeCm }
  // The area gives its place to one still to plant, which is selected.
  | { readonly type: 'areaReplanted'; readonly id: string; readonly area: PlanArea }
  // Selected with resize handles.
  | { readonly type: 'areaAdded'; readonly area: PlanArea }
  // Selected without handles.
  | { readonly type: 'areaPasted'; readonly area: PlanArea }
  | { readonly type: 'areaSplit'; readonly plan: AreaPlan; readonly selectedId: string }
  | { readonly type: 'areaRemoved' }
  | { readonly type: 'allRemoved' }
  | { readonly type: 'replacedFromBed'; readonly plan: AreaPlan; readonly bed: SizeCm }
  // The bed resized from its settings: one step, with the bed size before and after it.
  | {
      readonly type: 'resized';
      readonly plan: AreaPlan;
      readonly before: SizeCm;
      readonly after: SizeCm;
    }
  // Drops the problem shown: the save that follows reports its own.
  | { readonly type: 'restored'; readonly direction: HistoryDirection }
  // The garden took the present plan.
  | { readonly type: 'saved' }
  | { readonly type: 'selected'; readonly id: string | null }
  | { readonly type: 'resizingSet'; readonly active: boolean }
  | { readonly type: 'errorShown'; readonly error: DataError | null };

/** The plan of a bed as opened, on the area named by initialAreaId when the plan has it. */
export function startBedPlan(plan: AreaPlan, bed: SizeCm, initialAreaId?: string): BedPlanState {
  return {
    history: startHistory(plan),
    saved: plan,
    selectedId: plan.areas.find((area) => area.id === initialAreaId)?.id ?? null,
    resizingId: null,
    error: null,
    bed,
    sizes: new Map(),
  };
}

/** Whether the plan shown differs from the one the garden last took. */
export function planUnsaved(state: BedPlanState): boolean {
  return state.history.present !== state.saved;
}

/** The state after one event. */
export function bedPlanReducer(state: BedPlanState, event: BedPlanEvent): BedPlanState {
  const plan = state.history.present;
  switch (event.type) {
    case 'planChanged':
      return withPlan(state, event.plan);
    case 'areaUpdated':
      return withArea(
        state,
        event,
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- each edit names fields of the area's own kind (the plan's check refuses only a pattern or clearances on an area that is not rows)
        (area) => ({ ...area, ...event.values }) as PlanArea,
      );
    case 'areaReplaced':
      return withArea(state, event, () => event.area);
    case 'areaReplanted':
      return { ...withArea(state, event, () => event.area), selectedId: event.area.id, resizingId: null };
    case 'areaAdded': {
      const next = withPlan(state, { ...plan, areas: [...plan.areas, event.area] });
      return { ...next, selectedId: event.area.id, resizingId: event.area.id, error: null };
    }
    case 'areaPasted':
      return {
        ...withPlan(state, { ...plan, areas: [...plan.areas, event.area] }),
        selectedId: event.area.id,
        resizingId: null,
      };
    case 'areaSplit':
      return { ...withPlan(state, event.plan), selectedId: event.selectedId, resizingId: null, error: null };
    default:
      return selectionChanged(state, event);
  }
}

/** The plan Undo or Redo would restore, or null when there is nothing to step to. */
export function steppedPlan(state: BedPlanState, direction: HistoryDirection): AreaPlan | null {
  return stepped(state.history, direction)?.present ?? null;
}

// Removing areas, the history's own steps, the selection and the problem shown.
function selectionChanged(state: BedPlanState, event: BedPlanEvent): BedPlanState {
  const plan = state.history.present;
  switch (event.type) {
    case 'areaRemoved':
      return cleared(withPlan(state, { ...plan, areas: plan.areas.filter((area) => area.id !== state.selectedId) }));
    case 'allRemoved':
      return cleared(withPlan(state, { ...plan, areas: [] }));
    case 'replacedFromBed':
      return startBedPlan(event.plan, event.bed);
    case 'resized': {
      const next = resized(state, event);
      return { ...next, saved: next.history.present, resizingId: null, error: null };
    }
    case 'restored':
      return restored(state, event.direction);
    case 'saved':
      return state.saved === plan && !state.error ? state : { ...state, saved: plan, error: null };
    case 'selected':
      return event.id === state.selectedId ? state : { ...state, selectedId: event.id, resizingId: null };
    case 'resizingSet': {
      const resizingId = event.active ? state.selectedId : null;
      return resizingId === state.resizingId ? state : { ...state, resizingId };
    }
    case 'errorShown':
      return event.error === state.error ? state : { ...state, error: event.error };
    default:
      return state;
  }
}

// The state with nothing selected, no handles and no problem shown; the same state when it has none.
function cleared(state: BedPlanState): BedPlanState {
  return state.selectedId === null && state.resizingId === null && !state.error
    ? state
    : { ...state, selectedId: null, resizingId: null, error: null };
}

// The state with the plan as one more step, or the same state when the plan is no change. A plan
// that holds what the saved plan holds is the saved plan itself, so it is not unsaved.
function withPlan(state: BedPlanState, changed: AreaPlan): BedPlanState {
  const plan = planInPlace(changed, state.bed);
  const saved = sameData(plan, state.saved);
  const history = recorded(state.history, saved ? state.saved : plan);
  return history ? { ...state, history } : state;
}

// The state with one area changed. The plants standing are those of the plan last saved: a change
// on the way to a planting that can be laid out takes none away.
function withArea(
  state: BedPlanState,
  { id, replantedIn }: { readonly id: string; readonly replantedIn?: SizeCm },
  change: (area: PlanArea) => PlanArea,
): BedPlanState {
  const plan = state.history.present;
  const before = replantedIn && state.saved.areas.find((area) => area.id === id);
  const changed = (area: PlanArea) => (before ? withStandingPlants(before, change(area), replantedIn) : change(area));
  return withPlan(state, { ...plan, areas: plan.areas.map((area) => (area.id === id ? changed(area) : area)) });
}

// A resize as one step: the plan before it keeps the old bed size, the plan after it the new
// one; a resize that changes no area adds no step, and the plan shown takes the new size.
function resized(
  state: BedPlanState,
  { plan, before, after }: { readonly plan: AreaPlan; readonly before: SizeCm; readonly after: SizeCm },
): BedPlanState {
  const history = recorded(state.history, planInPlace(plan, after)) ?? state.history;
  const sizes = new Map(state.sizes);
  if (history !== state.history) sizes.set(state.history.present, before);
  sizes.set(history.present, after);
  const reachable = new Set([...history.past, history.present, ...history.future]);
  for (const kept of sizes.keys()) if (!reachable.has(kept)) sizes.delete(kept);
  return { ...state, history, bed: after, sizes };
}

// One step back or forward, keeping the selection when its area is still there.
function restored(state: BedPlanState, direction: HistoryDirection): BedPlanState {
  const history = stepped(state.history, direction);
  if (!history) return state;
  const kept = history.present.areas.some((area) => area.id === state.selectedId);
  const bed = state.sizes.get(history.present) ?? state.bed;
  return { ...state, history, bed, selectedId: kept ? state.selectedId : null, resizingId: null, error: null };
}

function stepped(history: UndoHistory<AreaPlan>, direction: HistoryDirection): UndoHistory<AreaPlan> | null {
  return direction === 'undo' ? undone(history) : redone(history);
}
