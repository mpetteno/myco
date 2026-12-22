/*
 * The area plan of one bed while it is edited: the plan with its Undo history and the selected
 * area, in the editing core's reducer (`utils/bedPlanState.ts`), and the catalogues its pickers
 * offer. The action that makes a new plan hands it to onSavePlan when it fits the bed; a plan
 * that does not fit, or that the garden refused, stays here as a draft, counts as dirty and
 * makes Back and closing the tab ask first. See docs/areas.md, "Editor".
 */

import { useEffect, useMemo, useReducer } from 'react';

import { planAdvice } from '@/domain/advice/plantingAdvice';
import type { PlantingSuggestion } from '@/domain/advice/suggestionEngine';
import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import type { PatternRowArea, AreaKind, AreaPurpose, BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { areaPlanFromBed, rowAreas } from '@/domain/layout/areaPlan';
import { validateAreaPlan } from '@/domain/layout/areaPlanValidation';
import type { Bed, BedBounds, BedPlanSave } from '@/domain/layout/bed';
import type { CropColorMap } from '@/domain/layout/cropColors';
import type { GardenDimensions } from '@/domain/layout/garden';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { PlantSnapshot, PlantingAdvice } from '@/domain/layout/plantingPlan';
import type { RowPattern } from '@/domain/layout/rowPattern';
import type { SuggestionContext } from '@/features/advice/hooks/useBedSuggestions';
import { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';
import type { BedAdvice } from '@/features/advice/types/bedAdvice';
import {
  bedPlanReducer,
  planUnsaved,
  startBedPlan,
  steppedPlan,
} from '@/features/layout-editor/bed/utils/bedPlanState';
import type { BedPlanEvent, HistoryDirection } from '@/features/layout-editor/bed/utils/bedPlanState';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { errorText } from '@/shared/errors/dataError';
import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useAreaChanges } from './useAreaChanges';
import { useBedLeave } from './useBedLeave';
import { useEditorReferences } from './useEditorReferences';
import { useMulchLayers } from './useMulchLayers';
import { useSuggestionComponent } from './useSuggestionComponent';

/** The plan of a bed while it is edited: its areas, the one selected, and what the catalogue offers. */
export type AreaPlanDraft = {
  plan: BedAreaPlan;
  selected: PlanArea | undefined;
  selectedId: string | null;
  /** Selects an area as the person does, hiding the handles of another. */
  selectArea: (id: string | null) => void;
  /** Adds a copied area, selected without resize handles. */
  pasteArea: (area: PlanArea) => void;
  catalogue: Catalogue | null;
  mixtures: readonly SeedMixture[];
  loading: boolean;
  /** Why the last action was refused, or empty. */
  error: string;
  /** Why the catalogues did not load, or empty; Retry loads them again. */
  referenceError: string;
  retry: () => void;
  updateArea: (id: string, values: Partial<PlanArea>) => void;
  /** Moves or resizes an area; returns why it was refused, or null. */
  bounds: (id: string, next: BedBounds) => string | null;
  chooseCrop: (plant: PlantSnapshot) => void;
  chooseMixture: (id: string) => void;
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
  draft: AreaPlanDraft;
  resizing: boolean;
  setResizing: (active: boolean) => void;
  bedAdvice: BedAdvice;
  rows: readonly PatternRowArea[];
  preview: PlanPreview;
  cropColors: CropColorMap;
  advice: readonly PlantingAdvice[];
  validation: string | null;
  /** The plan shown is not the one the garden last took. */
  dirty: boolean;
  leaving: boolean;
  /** Back asked whether to discard an unsaved plan. */
  confirmLeave: boolean;
  /** Closes the question and stays in the editor. */
  keepEditing: () => void;
  mulchCatalogue: MulchCatalogue | null;
  addLayer: () => void;
  chooseMaterial: (id: string, materialId: string) => void;
  setLayerMeasurement: (id: string, field: 'depthCm' | 'weightPerUnit', value: number | undefined) => void;
  adoptCatalogueSettings: (id: string) => void;
  removeLayer: (id: string) => void;
  reorderLayer: (id: string, step: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  back: () => void;
  discardAndBack: () => void;
  /** Takes the bed resized from its settings as one Undo step; Undo and Redo restore the size too. */
  recordResize: (next: Bed) => void;
  removeAllAreas: () => void;
};

/** The bed to edit, where its plan is saved, and how the editor goes back. */
export type BedEditorOptions = {
  bed: Bed;
  onSavePlan: (plans: BedPlanSave, size?: GardenDimensions) => string | null;
  beforeLeaving: () => Promise<string | null>;
  onBack: () => void;
  suggestionContext?: SuggestionContext;
  gardenBeds?: readonly Bed[];
  initialAreaId?: string;
};

export function useBedEditor({
  bed,
  onSavePlan,
  beforeLeaving,
  onBack,
  suggestionContext,
  gardenBeds,
  initialAreaId,
}: BedEditorOptions): BedEditor {
  const { t } = useI18n();
  const [state, dispatch] = useReducer(bedPlanReducer, bed, (opened) =>
    startBedPlan(areaPlanFromBed(opened), initialAreaId),
  );
  const { history, selectedId, resizingId, error } = state;
  const plan = history.present;
  const dirty = planUnsaved(state);
  const showError = (text: string) => dispatch({ type: 'errorShown', error: text });
  // Runs one event; a new plan it makes that is not saved goes to the garden when it fits the
  // bed, at `size` when it is restored across a resize, and the garden's answer is shown.
  function send(event: BedPlanEvent, size?: GardenDimensions) {
    const next = bedPlanReducer(state, event);
    dispatch(event);
    const made = next.history.present;
    if (made === plan || !planUnsaved(next) || validateAreaPlan(made, size ? { ...bed, ...size } : bed)) return;
    const problem = onSavePlan({ areaPlan: made }, size);
    dispatch(problem ? { type: 'errorShown', error: problem } : { type: 'saved' });
  }
  const references = useEditorReferences();
  const { catalogue, mixtures, mulchCatalogue, loading, referenceError } = references;
  const selected = plan.areas.find((area) => area.id === selectedId);
  const { suggestionComponentId, selectSuggestionComponent } = useSuggestionComponent(selected);
  const suggestions = useBedSuggestions(suggestionContext, {
    bed,
    plan,
    selectedId,
    componentId: suggestionComponentId,
    catalogue,
    mixtures,
  });
  const cropColors = useGardenCropColors([
    ...(gardenBeds ?? [bed]).filter((item) => item.id !== bed.id),
    { ...bed, areaPlan: plan },
  ]);
  const rows = useMemo(() => rowAreas(plan), [plan]);
  const preview = previewPlan(plan, bed);
  const advice = useMemo(() => (catalogue ? planAdvice(plan, catalogue) : []), [plan, catalogue]);
  const validation = useMemo(() => {
    const problem = validateAreaPlan(plan, bed);
    return problem && messageText(t, problem);
  }, [plan, bed, t]);
  const leave = useBedLeave({ beforeLeaving, onBack, showError });
  const sources = { catalogue, mixtures, bed, t };
  const changes = useAreaChanges({ plan, selected, send, sources, loading, suggestionComponentId });
  const layers = useMulchLayers({ selected, mulchCatalogue, updateArea: changes.updateArea });
  // An unsaved plan makes closing the tab ask first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  // A resize from the settings, which the garden already took, as one step of the plan history;
  // across it, Undo and Redo save the plan with its bed size in one change.
  function recordResize(next: Bed) {
    const value = areaPlanFromBed(next);
    const before = { widthCm: bed.widthCm, lengthCm: bed.lengthCm };
    send({ type: 'resized', plan: value, before, after: { widthCm: next.widthCm, lengthCm: next.lengthCm } });
  }
  function restore(direction: HistoryDirection) {
    const next = steppedPlan(state, direction);
    if (!next) return;
    const size = state.sizes.get(next);
    const resized = size && (size.widthCm !== bed.widthCm || size.lengthCm !== bed.lengthCm);
    send({ type: 'restored', direction }, resized ? size : undefined);
  }
  const { applySuggestion, ...areaChanges } = changes;

  return {
    bed,
    draft: {
      plan,
      selected,
      selectedId,
      selectArea: (id: string | null) => dispatch({ type: 'selected', id }),
      pasteArea: (area: PlanArea) => send({ type: 'areaPasted', area }),
      catalogue,
      mixtures,
      loading,
      error,
      referenceError: referenceError ? errorText(referenceError, t) : '',
      retry: references.retry,
      ...areaChanges,
    },
    resizing: !!resizingId && resizingId === selectedId && plan.areas.some((area) => area.id === resizingId),
    setResizing: (active: boolean) => dispatch({ type: 'resizingSet', active }),
    bedAdvice: {
      suggestions,
      location: suggestionContext?.location,
      componentId: suggestionComponentId,
      selectComponent: selectSuggestionComponent,
      selected,
      areas: plan.areas,
      busy: leave.leaving || loading,
      apply: (suggestion: PlantingSuggestion) => applySuggestion(suggestion),
      applyToArea: applySuggestion,
      addArea: changes.addArea,
    },
    rows,
    preview,
    cropColors,
    advice,
    validation,
    dirty,
    leaving: leave.leaving,
    confirmLeave: leave.confirmLeave,
    keepEditing: leave.dismissPrompt,
    mulchCatalogue,
    ...layers,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    undo: () => restore('undo'),
    redo: () => restore('redo'),
    back: () => {
      if (dirty) leave.askFirst();
      else void leave.returnToGarden();
    },
    discardAndBack: () => {
      send({ type: 'replacedFromBed', plan: areaPlanFromBed(bed) });
      leave.dismissPrompt();
      void leave.returnToGarden();
    },
    recordResize,
    removeAllAreas: () => send({ type: 'allRemoved' }),
  };
}
