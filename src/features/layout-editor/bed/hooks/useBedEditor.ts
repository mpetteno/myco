/*
 * The area plan of one bed while it is edited: the plan with its Undo history and the selected
 * area, in the editing core's reducer (`utils/bedPlanState.ts`), and the catalogues its pickers
 * offer. The action that makes a new plan hands it to onSavePlan when it fits the bed; a plan
 * that does not fit, or that the garden refused, stays here as a draft, counts as dirty and
 * makes Back and closing the tab ask first. It returns a slice for each part: the plan as shown,
 * the catalogues, the advice, Undo and Redo, leaving, and the changes. See docs/areas.md, "Editor".
 */

import { useEffect, useMemo, useReducer, useRef } from 'react';

import { areaCompanionAdvice } from '@/domain/advice/bedCompanions';
import type { CompanionPair } from '@/domain/advice/bedCompanions';
import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import type { PatternRowArea, AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { areaPlanFromBed, rowAreas } from '@/domain/layout/areaPlan';
import { validateAreaPlan } from '@/domain/layout/areaPlanValidation';
import type { Bed, BedPlanSave } from '@/domain/layout/bed';
import type { CropColorMap } from '@/domain/layout/cropColors';
import type { SizeCm } from '@/domain/layout/garden';
import { firstFieldProblem } from '@/domain/layout/planFieldProblems';
import type { PlanFieldProblem } from '@/domain/layout/planFieldProblems';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { SuggestionContext } from '@/features/advice/hooks/useBedSuggestions';
import { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';
import type { BedAdvice } from '@/features/advice/types/bedAdvice';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import {
  bedPlanReducer,
  planUnsaved,
  startBedPlan,
  steppedPlan,
} from '@/features/layout-editor/bed/utils/bedPlanState';
import type { BedPlanEvent, BedPlanState, HistoryDirection } from '@/features/layout-editor/bed/utils/bedPlanState';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { errorText, invalidError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { messageText } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { AreaChanges } from './useAreaChanges';
import { useAreaChanges } from './useAreaChanges';
import { useBedLeave } from './useBedLeave';
import { useEditorReferences } from './useEditorReferences';
import type { MulchLayerActions } from './useMulchLayers';
import { useMulchLayers } from './useMulchLayers';
import { useSuggestionComponent } from './useSuggestionComponent';

/** The plan as the editor shows it, and what is worked out from it. */
export type BedPlanView = {
  readonly areaPlan: AreaPlan;
  readonly selected: PlanArea | undefined;
  readonly selectedId: string | null;
  readonly rows: readonly PatternRowArea[];
  readonly preview: PlanPreview;
  readonly cropColors: CropColorMap;
  readonly advice: readonly CompanionPair[];
  /** The first field with a value that cannot be saved, which says why under itself; null when there is none. */
  readonly fieldProblem: PlanFieldProblem | null;
  /** Why the plan cannot be saved, or null. */
  readonly validationError: string | null;
  /** Why the last action was refused, or empty. */
  readonly error: string;
  /** The plan shown is not the one the garden last took. */
  readonly dirty: boolean;
  /** Whether the selected area shows its resize handles. */
  readonly resizing: boolean;
};

/** What the pickers offer, and whether it loaded. */
export type BedCatalogues = {
  readonly catalogue: PlantCatalogue | null;
  readonly mixtures: readonly SeedMixture[];
  readonly mulch: MulchCatalogue | null;
  readonly loading: boolean;
  /** Why the catalogues did not load, or empty; retry loads them again. */
  readonly error: string;
  readonly retry: () => void;
};

/** Undo and Redo of the plan. */
export type BedPlanHistory = {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly undo: () => void;
  readonly redo: () => void;
  /** Whether a step takes the selected area away. */
  readonly dropsSelected: (direction: HistoryDirection) => boolean;
};

/** Leaving the editor: Back asks first while the plan is unsaved. */
export type BedLeave = {
  readonly leaving: boolean;
  /** Back asked whether to discard the unsaved plan. */
  readonly asking: boolean;
  readonly back: () => void;
  /** Puts back the plan the garden has, and leaves. */
  readonly discard: () => void;
  /** Closes the question and stays in the editor. */
  readonly keepEditing: () => void;
};

/** Every change the editor makes to the plan; a refused one shows why. */
export type BedPlanActions = Omit<AreaChanges, 'applySuggestion'> & {
  /** Selects an area as the person does, hiding the handles of another. */
  readonly selectArea: (id: string | null) => void;
  /** Adds a copied area, selected without resize handles. */
  readonly pasteArea: (area: PlanArea) => void;
  readonly removeAllAreas: () => void;
  readonly setResizing: (active: boolean) => void;
  /** Takes the bed resized from its settings as one Undo step; Undo and Redo restore the size too. */
  readonly recordResize: (next: Bed) => void;
  readonly mulch: MulchLayerActions;
};

/** The bed editor's core, a slice for each part: see the top of this file. */
export type BedPlanEditor = {
  readonly plan: BedPlanView;
  readonly catalogues: BedCatalogues;
  readonly suggestions: BedAdvice;
  readonly history: BedPlanHistory;
  readonly leave: BedLeave;
  readonly act: BedPlanActions;
};

/** The bed to edit, where its plan is saved, and how the editor goes back. */
export type BedEditorOptions = {
  bed: Bed;
  onSavePlan: (plans: BedPlanSave, size?: SizeCm) => Message | null;
  beforeLeaving: () => Promise<DataError | null>;
  onBack: () => void;
  suggestionContext?: SuggestionContext;
  gardenBeds?: readonly Bed[];
  initialAreaId?: string;
  /** Told before each new plan is saved: what the page said about the change before it no longer holds. */
  onEdit?: () => void;
};

export function useBedEditor({
  bed,
  onSavePlan,
  beforeLeaving,
  onBack,
  suggestionContext,
  gardenBeds,
  initialAreaId,
  onEdit,
}: BedEditorOptions): BedPlanEditor {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [state, dispatch] = useReducer(bedPlanReducer, bed, (opened) =>
    startBedPlan(areaPlanFromBed(opened), initialAreaId),
  );
  // The state after the events run since this render, so that a second change in one action
  // starts from the first.
  const ran = useRef<{ readonly from: BedPlanState; readonly to: BedPlanState } | null>(null);
  const { history, selectedId, resizingId, error } = state;
  const plan = history.present;
  const dirty = planUnsaved(state);
  // A problem shown and the resize handles change no plan, so they need not start from the
  // events before; a selection does, since Remove takes the selected area.
  const showError = (failure: DataError) => dispatch({ type: 'errorShown', error: failure });
  function latest(): BedPlanState {
    return ran.current?.from === state ? ran.current.to : state;
  }
  function run(event: BedPlanEvent): BedPlanState {
    const to = bedPlanReducer(latest(), event);
    ran.current = { from: state, to };
    dispatch(event);
    return to;
  }
  // Runs one event; a new plan it makes that is not saved goes to the garden when it fits the
  // bed, at `size` when it is restored across a resize, and the garden's answer is shown.
  function send(event: BedPlanEvent, size?: SizeCm) {
    const before = latest().history.present;
    const next = run(event);
    const made = next.history.present;
    if (made !== before) onEdit?.();
    if (made === before || !planUnsaved(next) || validateAreaPlan(made, size ? { ...bed, ...size } : bed)) return;
    const problem = onSavePlan({ areaPlan: made }, size);
    run(problem ? { type: 'errorShown', error: invalidError(problem) } : { type: 'saved' });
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
  const rows = rowAreas(plan);
  const preview = previewPlan(plan, bed);
  // Kept by hand: the advice compares every pair of crops in the plan.
  const advice = useMemo(() => (catalogue ? areaCompanionAdvice(plan, catalogue) : []), [plan, catalogue]);
  // Kept by hand: the check lays out every row of the plan.
  const problem = useMemo(() => validateAreaPlan(plan, bed), [plan, bed]);
  const validationError = problem && messageText(t, problem, display.entry);
  const leave = useBedLeave({ beforeLeaving, onBack, showError });
  const sources = { catalogue, mixtures, bed };
  const changes = useAreaChanges({ plan, selected, send, sources, loading, suggestionComponentId });
  const layers = useMulchLayers({ selected, mulchCatalogue, updateArea: changes.updateArea });
  // Corrected or undone meanwhile: nothing is left to ask about, nor later unless Back is pressed again.
  if (useChanged([dirty]) && !dirty && leave.confirmLeave) leave.dismissPrompt();
  // An unsaved plan makes closing the tab ask first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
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
    const now = latest();
    const next = steppedPlan(now, direction);
    if (!next) return;
    const size = now.sizes.get(next);
    const resized = size && (size.widthCm !== bed.widthCm || size.lengthCm !== bed.lengthCm);
    send({ type: 'restored', direction }, resized ? size : undefined);
  }
  const { applySuggestion, ...areaChanges } = changes;

  return {
    plan: {
      areaPlan: plan,
      selected,
      selectedId,
      rows,
      preview,
      cropColors,
      advice,
      fieldProblem: validationError ? firstFieldProblem(plan) : null,
      validationError,
      error: error ? errorText(error, t, display.entry) : '',
      dirty,
      resizing: !!resizingId && resizingId === selectedId && plan.areas.some((area) => area.id === resizingId),
    },
    catalogues: {
      catalogue,
      mixtures,
      mulch: mulchCatalogue,
      loading,
      error: referenceError ? errorText(referenceError, t) : '',
      retry: references.retry,
    },
    suggestions: {
      suggestions,
      location: suggestionContext?.location,
      componentId: suggestionComponentId,
      selectComponent: selectSuggestionComponent,
      selected,
      areas: plan.areas,
      busy: leave.leaving || loading,
      catalogueFailed: !!referenceError,
      apply: (suggestion: PlantingSuggestion) => applySuggestion(suggestion),
      applyToArea: applySuggestion,
      addArea: changes.addArea,
    },
    history: {
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      undo: () => restore('undo'),
      redo: () => restore('redo'),
      dropsSelected: (direction) => !!selected && !holdsArea(steppedPlan(state, direction), selected.id),
    },
    leave: {
      leaving: leave.leaving,
      asking: leave.confirmLeave,
      back: () => (dirty ? leave.askFirst() : void leave.returnToGarden()),
      discard: () => {
        send({ type: 'replacedFromBed', plan: areaPlanFromBed(bed) });
        leave.dismissPrompt();
        void leave.returnToGarden();
      },
      keepEditing: leave.dismissPrompt,
    },
    act: {
      ...areaChanges,
      selectArea: (id: string | null) => void run({ type: 'selected', id }),
      pasteArea: (area: PlanArea) => send({ type: 'areaPasted', area }),
      removeAllAreas: () => send({ type: 'allRemoved' }),
      setResizing: (active: boolean) => dispatch({ type: 'resizingSet', active }),
      recordResize,
      mulch: layers,
    },
  };
}

const holdsArea = (plan: AreaPlan | null, id: string) => !!plan?.areas.some((area) => area.id === id);
