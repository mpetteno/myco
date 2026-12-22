/*
 * The changes the bed editor makes to the plan's areas: moving, planting, a new kind or purpose,
 * adding, splitting, removing, and applying suggestions. See docs/areas.md, "Editor".
 */

import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { AreaKind, AreaPurpose, BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { MAX_AREAS } from '@/domain/layout/areaPlan';
import type { BedBounds } from '@/domain/layout/bed';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { changeRowPattern, splitPlanArea } from '@/domain/layout/rowPatternEdits';
import type { AreaEdit, AreaSources } from '@/features/layout-editor/bed/utils/areaChanges';
import {
  cropChoice,
  kindChange,
  mixtureChoice,
  newArea,
  purposeChange,
  suggestionChange,
} from '@/features/layout-editor/bed/utils/areaChanges';
import type { BedPlanEvent } from '@/features/layout-editor/bed/utils/bedPlanState';
import { invalidError } from '@/shared/errors/dataError';
import type { Message } from '@/shared/i18n/i18n';

/** The plan, the selected area, what changes draw on, and where the changes go. */
export type AreaChangeOptions = {
  readonly plan: BedAreaPlan;
  readonly selected: PlanArea | undefined;
  /** The editing core's reducer, which records each change as one Undo step. */
  readonly send: (event: BedPlanEvent) => void;
  readonly sources: AreaSources;
  readonly loading: boolean;
  readonly suggestionComponentId: string | null;
};

/** Every change the editor makes to the areas. */
export type AreaChanges = {
  readonly updateArea: (id: string, values: Partial<PlanArea>) => void;
  readonly bounds: (id: string, next: BedBounds) => Message | null;
  readonly chooseCrop: (plant: PlantSnapshot) => void;
  readonly chooseMixture: (id: string) => void;
  readonly changePattern: (kind: RowPattern['kind'], retainedId?: string) => void;
  readonly changeKind: (kind: AreaKind, purpose?: AreaPurpose, retainedId?: string) => void;
  readonly changePurpose: (purpose: AreaPurpose) => void;
  readonly addArea: () => boolean;
  readonly splitSelected: () => void;
  readonly removeSelected: () => void;
  readonly applySuggestion: (suggestion: PlantingSuggestion, areaId?: string, componentId?: string | null) => void;
};

/** Changes the areas through the editing core, so each change can be undone. */
export function useAreaChanges(options: AreaChangeOptions): AreaChanges {
  const { plan, selected, send, sources, loading, suggestionComponentId } = options;
  const updateArea = (id: string, values: Partial<PlanArea>) => send({ type: 'areaUpdated', id, values });
  const showError = (error: Message | null) => send({ type: 'errorShown', error: invalidError(error) });
  // Applies a change to one area, or shows why it cannot; unless keepError, it drops an earlier problem.
  function apply(id: string, edit: AreaEdit, { keepError = false }: { keepError?: boolean } = {}) {
    if (!edit) return;
    if ('error' in edit) return showError(edit.error);
    if (!keepError) showError(null);
    if ('values' in edit) updateArea(id, edit.values);
    else if ('plan' in edit) send({ type: 'planChanged', plan: edit.plan });
    else send({ type: 'areaReplaced', id, area: edit.area });
  }
  function bounds(id: string, next: BedBounds): Message | null {
    const areas = resizePlanAreas(plan, id, next, sources.bed);
    if (!areas) return { key: 'editor.areaPositionBlocked' };
    send({ type: 'planChanged', plan: { ...plan, areas } });
    return null;
  }
  function applySuggestion(suggestion: PlantingSuggestion, areaId = selected?.id, componentId = suggestionComponentId) {
    const target = plan.areas.find((area) => area.id === areaId);
    if (!target || target.id !== suggestion.areaId) return;
    apply(target.id, suggestionChange(plan, target, { suggestion, componentId }, sources));
  }
  function addArea() {
    const edit = newArea(plan.areas, sources, loading);
    if (!edit || !('area' in edit)) {
      showError(edit && 'error' in edit ? edit.error : null);
      return false;
    }
    send({ type: 'areaAdded', area: edit.area });
    return true;
  }
  function splitSelected() {
    send({ type: 'resizingSet', active: false });
    if (!selected || plan.areas.length >= MAX_AREAS) return;
    const result = splitPlanArea(plan, selected.id, sources.bed);
    if (!result) return;
    if ('error' in result) showError(result.error);
    else send({ type: 'areaSplit', plan: result.plan, selectedId: result.selectedId });
  }

  return {
    updateArea,
    bounds,
    chooseCrop: (plant: PlantSnapshot) => {
      if (selected) apply(selected.id, cropChoice(selected, plant), { keepError: true });
    },
    chooseMixture: (id: string) => {
      if (selected) apply(selected.id, mixtureChoice(selected, id, sources), { keepError: true });
    },
    changePattern: (kind: RowPattern['kind'], retainedId?: string) => {
      if (selected) send({ type: 'planChanged', plan: changeRowPattern(plan, selected.id, kind, retainedId) });
    },
    changeKind: (kind: AreaKind, purpose: AreaPurpose = selected?.purpose ?? 'crop', retainedId?: string) => {
      if (selected) apply(selected.id, kindChange(selected, { kind, purpose, retainedId }, sources));
    },
    changePurpose: (purpose: AreaPurpose) => {
      if (selected) apply(selected.id, purposeChange(selected, purpose, sources));
    },
    addArea,
    splitSelected,
    removeSelected: () => send({ type: 'areaRemoved' }),
    applySuggestion,
  };
}
