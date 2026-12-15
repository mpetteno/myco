/*
 * The area plan of one bed while it is edited: the plan with its Undo history, the selected
 * area, and the catalogues its pickers offer. Each valid plan that differs from the last one
 * handed over goes once to onSavePlan; an invalid plan stays here as a draft, counts as dirty
 * and makes Back ask first. See docs/areas.md, "Editor".
 */

import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { planAdvice } from '@/domain/advice/plantingAdvice';
import type { PlantingSuggestion } from '@/domain/advice/suggestionEngine';
import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { PatternRowArea, AreaKind, AreaPurpose, BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { areaPlanFromBed, rowAreas } from '@/domain/layout/areaPlan';
import { validateAreaPlan } from '@/domain/layout/areaPlanValidation';
import type { Bed, BedBounds, BedPlans } from '@/domain/layout/bed';
import type { CropColorMap } from '@/domain/layout/cropColors';
import type { GardenDimensions } from '@/domain/layout/garden';
import type { GroundWork } from '@/domain/layout/groundWork';
import type { PlantingPreview } from '@/domain/layout/plantingGeometry';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import type { PlantSnapshot, PlantingAdvice } from '@/domain/layout/plantingPlan';
import type { RowPattern } from '@/domain/layout/rowPattern';
import type { BedSuggestionState, SuggestionContext } from '@/features/advice/hooks/useBedSuggestions';
import { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useUndoState } from '@/shared/hooks/useUndoState';
import type { UndoState } from '@/shared/hooks/useUndoState';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useAreaChanges } from './useAreaChanges';
import { useAreaSelection } from './useAreaSelection';
import { useBedLeave } from './useBedLeave';
import { useEditorReferences } from './useEditorReferences';
import { useMulchLayers } from './useMulchLayers';
import { usePlanAutoSave } from './usePlanAutoSave';
import { useSuggestionComponent } from './useSuggestionComponent';

/** The plan of a bed while it is edited: its areas, the one selected, and what the catalogue offers. */
export type AreaPlanDraft = {
  plan: BedAreaPlan;
  /** Returns false when the update changes nothing. */
  setPlan: (update: SetStateAction<BedAreaPlan>) => boolean;
  selected: PlanArea | undefined;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  catalogue: Catalogue | null;
  mixtures: readonly SeedMixture[];
  loading: boolean;
  /** Why the last action was refused, or empty. */
  error: string;
  setError: Dispatch<SetStateAction<string>>;
  /** Why the catalogues did not load, or empty; Retry loads them again. */
  referenceError: string;
  retry: () => void;
  updateArea: (id: string, values: Partial<PlanArea>) => void;
  /** Moves or resizes an area; returns why it was refused, or null. */
  bounds: (id: string, next: BedBounds) => string | null;
  choosePlant: (key: string) => void;
  plantFor: (key: string) => PlantSnapshot | undefined;
  changePattern: (kind: RowPattern['kind'], retainedId?: string) => void;
  changeKind: (kind: AreaKind, purpose?: AreaPurpose, retainedId?: string) => void;
  changePurpose: (purpose: AreaPurpose) => void;
  /** Returns false when the bed cannot take another area. */
  addArea: () => boolean;
  splitSelected: () => void;
  removeSelected: () => void;
};

/** Everything the bed editor shows and can do. */
export type BedEditor = {
  bed: Bed;
  userId: string;
  setGroundWork: (areaId: string | undefined, work: readonly GroundWork[]) => void;
  draft: AreaPlanDraft;
  resizing: boolean;
  setResizing: (active: boolean) => void;
  suggestionComponentId: string | null;
  selectSuggestionComponent: (componentId: string) => void;
  suggestions: BedSuggestionState;
  suggestionLocation: GardenLocation | undefined;
  applySuggestion: (suggestion: PlantingSuggestion) => void;
  applyAreaSuggestion: (suggestion: PlantingSuggestion, areaId?: string, componentId?: string | null) => void;
  rows: readonly PatternRowArea[];
  preview: PlantingPreview;
  cropColors: CropColorMap;
  advice: readonly PlantingAdvice[];
  validation: string | null;
  dirty: boolean;
  leaving: boolean;
  confirmLeave: boolean;
  setConfirmLeave: Dispatch<SetStateAction<boolean>>;
  mulchCatalogue: MulchCatalogue | null;
  addLayer: () => void;
  chooseMaterial: (id: string, materialId: string) => void;
  setLayerMeasurement: (id: string, field: 'depthCm' | 'weightPerUnit', value: number | undefined) => void;
  useCatalogueLayerSettings: (id: string) => void;
  removeLayer: (id: string) => void;
  reorderLayer: (id: string, step: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  back: () => void;
  discardAndBack: () => void;
  discardDraft: () => void;
  /** Takes the bed resized from its settings as one Undo step; Undo and Redo restore the size too. */
  recordResize: (next: Bed) => void;
  removeAllAreas: () => void;
};

/** The bed to edit, where its plan is saved, and how the editor goes back. */
export type BedEditorOptions = {
  bed: Bed;
  userId: string;
  onSavePlan: (plans: BedPlans, size?: GardenDimensions) => string | null;
  beforeLeaving: () => Promise<string | null>;
  onBack: () => void;
  suggestionContext?: SuggestionContext;
  gardenBeds?: readonly Bed[];
  initialAreaId?: string;
};

// What the resize steps need: the bed, the plan history, and how a plan is saved.
type ResizeStepOptions = {
  readonly bed: Bed;
  readonly edits: UndoState<BedAreaPlan>;
  readonly onSavePlan: (plans: BedPlans, size?: GardenDimensions) => string | null;
  readonly markSaved: (plan: BedAreaPlan) => void;
};

export function useBedEditor({
  bed,
  userId,
  onSavePlan,
  beforeLeaving,
  onBack,
  suggestionContext,
  gardenBeds,
  initialAreaId,
}: BedEditorOptions): BedEditor {
  const { t } = useI18n();
  const [initial] = useState(() => areaPlanFromBed(bed));
  const edits = useUndoState<BedAreaPlan>(initial);
  const plan = edits.value,
    setPlan = edits.setValue;
  const [error, setError] = useState('');
  const selection = useAreaSelection(initial, plan, initialAreaId);
  const { selectedId, setSelectedId, setResizingId } = selection;
  const references = useEditorReferences(userId);
  const { catalogue, mixtures, mulchCatalogue, loading, referenceError, attempt } = references;
  const selected = plan.areas.find((area) => area.id === selectedId);
  const { suggestionComponentId, selectSuggestionComponent } = useSuggestionComponent(selected);
  const suggestions = useBedSuggestions(
    userId,
    suggestionContext,
    { bed, plan, selectedId, componentId: suggestionComponentId, catalogue, mixtures },
    attempt,
  );
  const cropColors = useGardenCropColors([
    ...(gardenBeds ?? [bed]).filter((item) => item.id !== bed.id),
    { ...bed, areaPlan: plan },
  ]);
  const rows = useMemo(() => rowAreas(plan), [plan]);
  const preview = useMemo(
    () =>
      rows.length ? previewPlanting(plan, bed, cropColors, t) : { points: [], rowGuides: [], counts: [], error: null },
    [plan, rows, bed, cropColors, t],
  );
  const advice = useMemo(() => (catalogue ? planAdvice(plan, catalogue) : []), [plan, catalogue]);
  const validation = useMemo(() => validateAreaPlan(plan, bed, t), [plan, bed, t]);
  const { dirty, markSaved, forgetAttempt } = usePlanAutoSave({ plan, validation, onSavePlan, setError });
  const leave = useBedLeave({ beforeLeaving, onBack, setError });
  const sources = { catalogue, mixtures, bed, t };
  const changes = useAreaChanges({
    plan,
    setPlan,
    selected,
    selection,
    sources,
    loading,
    suggestionComponentId,
    setError,
  });
  const layers = useMulchLayers({ selected, mulchCatalogue, updateArea: changes.updateArea });
  function removeAllAreas() {
    setResizingId(null);
    forgetAttempt();
    setPlan((current) => ({ ...current, areas: [] }));
    setSelectedId(null);
    setError('');
  }
  function resetFromBed(next: Bed) {
    setResizingId(null);
    const value = areaPlanFromBed(next);
    edits.reset(value);
    setSelectedId(null);
    markSaved(value);
    forgetAttempt();
    setError('');
  }
  const resizes = useResizeSteps({ bed, edits, onSavePlan, markSaved });
  function recordResize(next: Bed) {
    setResizingId(null);
    resizes.record(next);
    forgetAttempt();
    setError('');
  }
  function restoreEdit(next: BedAreaPlan | null) {
    if (!next) return;
    setResizingId(null);
    forgetAttempt();
    setSelectedId(next.areas.some((area) => area.id === selectedId) ? selectedId : null);
    setError(resizes.restore(next) ?? '');
  }
  const discardDraft = () => resetFromBed(bed);
  const { setGroundWork, applySuggestion, ...areaChanges } = changes;

  return {
    bed,
    userId,
    setGroundWork,
    draft: {
      plan,
      setPlan,
      selected,
      selectedId,
      setSelectedId: selection.selectArea,
      catalogue,
      mixtures,
      loading,
      error,
      setError,
      referenceError: referenceError ? storageErrorText(referenceError, t) : '',
      retry: references.retry,
      ...areaChanges,
    },
    resizing: selection.resizing,
    setResizing: selection.setResizing,
    suggestionComponentId,
    selectSuggestionComponent,
    suggestions,
    suggestionLocation: suggestionContext?.location,
    applySuggestion: (suggestion: PlantingSuggestion) => applySuggestion(suggestion),
    applyAreaSuggestion: applySuggestion,
    rows,
    preview,
    cropColors,
    advice,
    validation,
    dirty,
    leaving: leave.leaving,
    confirmLeave: leave.confirmLeave,
    setConfirmLeave: leave.setConfirmLeave,
    mulchCatalogue,
    ...layers,
    canUndo: edits.canUndo,
    canRedo: edits.canRedo,
    undo: () => restoreEdit(edits.undo()),
    redo: () => restoreEdit(edits.redo()),
    back: () => {
      if (dirty) leave.setConfirmLeave(true);
      else void leave.returnToGarden();
    },
    discardAndBack: () => {
      discardDraft();
      leave.setConfirmLeave(false);
      void leave.returnToGarden();
    },
    discardDraft,
    recordResize,
    removeAllAreas,
  };
}

// A resize from the settings as one step of the plan history. The bed size of the plans on either
// side of a resize is kept; any other plan has the size of the bed. A resize that changes no area
// adds no step, and the plan shown takes the new size. Across a resize, Undo and Redo save the plan
// with its bed size in one change, and return why that failed, or null.
function useResizeSteps({ bed, edits, onSavePlan, markSaved }: ResizeStepOptions) {
  const [sizes] = useState(() => new WeakMap<BedAreaPlan, GardenDimensions>());
  return {
    record(next: Bed) {
      const value = areaPlanFromBed(next);
      const previous = edits.current.current;
      if (edits.setValue(value)) sizes.set(previous, { widthCm: bed.widthCm, lengthCm: bed.lengthCm });
      sizes.set(edits.current.current, { widthCm: next.widthCm, lengthCm: next.lengthCm });
      markSaved(value);
    },
    restore(next: BedAreaPlan): string | null {
      const size = sizes.get(next);
      if (!size || (size.widthCm === bed.widthCm && size.lengthCm === bed.lengthCm)) return null;
      const problem = onSavePlan({ areaPlan: next }, size);
      if (!problem) markSaved(next);
      return problem;
    },
  };
}
