/*
 * The changes the bed editor makes to the plan's areas: moving, planting, a new kind or purpose,
 * adding, splitting, removing, and applying suggestions. See docs/areas.md, "Editor".
 */

import type { SetStateAction } from 'react';

import type { PlantingSuggestion } from '@/domain/advice/suggestionEngine';
import type { AreaKind, AreaPurpose, BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { MAX_AREAS } from '@/domain/layout/areaPlan';
import type { BedBounds } from '@/domain/layout/bed';
import type { GroundWork } from '@/domain/layout/groundWork';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { changeRowPattern, splitPlanArea } from '@/domain/layout/rowPatternEdits';
import type { AreaEdit, AreaSources } from '@/features/layout-editor/bed/utils/areaChanges';
import {
  kindChange,
  newArea,
  plantChoice,
  plantSnapshot,
  purposeChange,
  suggestionChange,
} from '@/features/layout-editor/bed/utils/areaChanges';

import type { AreaSelection } from './useAreaSelection';

/** The plan, the selected area, what changes draw on, and where a change reports a problem. */
export type AreaChangeOptions = {
  readonly plan: BedAreaPlan;
  readonly setPlan: (update: SetStateAction<BedAreaPlan>) => boolean;
  readonly selected: PlanArea | undefined;
  readonly selection: AreaSelection;
  readonly sources: AreaSources;
  readonly loading: boolean;
  readonly suggestionComponentId: string | null;
  readonly setError: (error: string) => void;
};

/** Every change the editor makes to the areas. */
export type AreaChanges = {
  readonly updateArea: (id: string, values: Partial<PlanArea>) => void;
  readonly bounds: (id: string, next: BedBounds) => string | null;
  readonly choosePlant: (key: string) => void;
  readonly plantFor: (key: string) => PlantSnapshot | undefined;
  readonly changePattern: (kind: RowPattern['kind'], retainedId?: string) => void;
  readonly changeKind: (kind: AreaKind, purpose?: AreaPurpose, retainedId?: string) => void;
  readonly changePurpose: (purpose: AreaPurpose) => void;
  readonly addArea: () => boolean;
  readonly splitSelected: () => void;
  readonly removeSelected: () => void;
  readonly applySuggestion: (suggestion: PlantingSuggestion, areaId?: string, componentId?: string | null) => void;
  readonly setGroundWork: (areaId: string | undefined, work: readonly GroundWork[]) => void;
};

/** Changes the areas through setPlan, so each change can be undone. */
export function useAreaChanges(options: AreaChangeOptions): AreaChanges {
  const { plan, setPlan, selected, selection, sources, loading, suggestionComponentId, setError } = options;
  const { selectedId, setSelectedId, setResizingId } = selection;
  function updateArea(id: string, values: Partial<PlanArea>) {
    setPlan((current) => ({
      ...current,
      areas: current.areas.map((area) => (area.id === id ? ({ ...area, ...values } as PlanArea) : area)),
    }));
  }
  // Applies a change to one area, or shows why it cannot; unless keepError, it drops an earlier problem.
  function apply(id: string, edit: AreaEdit, { keepError = false }: { keepError?: boolean } = {}) {
    if (!edit) return;
    if ('error' in edit) return setError(edit.error);
    if (!keepError) setError('');
    if ('values' in edit) updateArea(id, edit.values);
    else if ('plan' in edit) setPlan(edit.plan);
    else {
      const next = edit.area;
      setPlan((current) => ({ ...current, areas: current.areas.map((area) => (area.id === id ? next : area)) }));
    }
  }
  function bounds(id: string, next: BedBounds) {
    const areas = resizePlanAreas(plan, id, next, sources.bed);
    if (!areas) return sources.t('editor.areaPositionBlocked');
    setPlan({ ...plan, areas });
    return null;
  }
  function applySuggestion(suggestion: PlantingSuggestion, areaId = selected?.id, componentId = suggestionComponentId) {
    const target = plan.areas.find((area) => area.id === areaId);
    if (!target || target.id !== suggestion.areaId) return;
    apply(target.id, suggestionChange(plan, target, { suggestion, componentId }, sources));
  }
  function addArea() {
    setError('');
    const edit = newArea(plan.areas, sources, loading);
    if (!edit || !('area' in edit)) {
      if (edit && 'error' in edit) setError(edit.error);
      return false;
    }
    setPlan({ ...plan, areas: [...plan.areas, edit.area] });
    setSelectedId(edit.area.id);
    setResizingId(edit.area.id);
    return true;
  }
  function splitSelected() {
    setResizingId(null);
    if (!selected || plan.areas.length >= MAX_AREAS) return;
    const result = splitPlanArea(plan, selected.id, sources.bed, sources.t);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (result.plan) {
      setError('');
      setPlan(result.plan);
      setSelectedId(result.selectedId!);
    }
  }

  return {
    updateArea,
    bounds,
    choosePlant: (key: string) => {
      if (selected) apply(selected.id, plantChoice(selected, key, sources), { keepError: true });
    },
    plantFor: (key: string) => plantSnapshot(sources.catalogue, key),
    changePattern: (kind: RowPattern['kind'], retainedId?: string) => {
      if (selected) setPlan(changeRowPattern(plan, selected.id, kind, retainedId));
    },
    changeKind: (kind: AreaKind, purpose: AreaPurpose = selected?.purpose ?? 'crop', retainedId?: string) => {
      if (selected) apply(selected.id, kindChange(selected, { kind, purpose, retainedId }, sources));
    },
    changePurpose: (purpose: AreaPurpose) => {
      if (selected) apply(selected.id, purposeChange(selected, purpose, sources));
    },
    addArea,
    splitSelected,
    removeSelected: () => {
      setResizingId(null);
      setPlan({ ...plan, areas: plan.areas.filter((area) => area.id !== selectedId) });
      setSelectedId(null);
      setError('');
    },
    applySuggestion,
    setGroundWork: (areaId: string | undefined, work: readonly GroundWork[]) => {
      const groundWork = work.length ? work : undefined;
      setPlan((current) =>
        areaId
          ? { ...current, areas: current.areas.map((area) => (area.id === areaId ? { ...area, groundWork } : area)) }
          : { ...current, groundWork },
      );
    },
  };
}
