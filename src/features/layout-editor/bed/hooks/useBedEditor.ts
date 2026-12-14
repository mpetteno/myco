/*
 * The area plan of one bed while it is edited: the plan with its Undo history, the selected
 * area, and the catalogues its pickers offer. Each valid plan that differs from the last one
 * handed over goes once to onSavePlan; an invalid plan stays here as a draft, counts as dirty
 * and makes Back ask first. See docs/areas.md, "Editor".
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { replacePatternCrop } from '@/domain/advice/patternReplacement';
import { planAdvice } from '@/domain/advice/plantingAdvice';
import type { PlantingSuggestion } from '@/domain/advice/suggestionEngine';
import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import { snapshotMulchMaterial } from '@/domain/catalogue/mulchCatalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { snapshotSeedMixture } from '@/domain/catalogue/seedMixture';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type {
  PatternRowArea,
  AreaKind,
  AreaPurpose,
  BedAreaPlan,
  PlanArea,
  SeedSelection,
} from '@/domain/layout/areaPlan';
import { MAX_AREAS, emptyMixtureSelection, areaPlanFromBed, rowAreas } from '@/domain/layout/areaPlan';
import { validateAreaPlan } from '@/domain/layout/areaPlanValidation';
import type { Bed, BedBounds, BedPlans } from '@/domain/layout/bed';
import type { CropColorMap } from '@/domain/layout/cropColors';
import type { GroundWork } from '@/domain/layout/groundWork';
import { mulchEstimateSettings } from '@/domain/layout/mulchEstimate';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { freeArea } from '@/domain/layout/plantingAreas';
import type { PlantingPreview } from '@/domain/layout/plantingGeometry';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import type { PlantSnapshot, PlantingAdvice } from '@/domain/layout/plantingPlan';
import {
  DEFAULT_AREA_ROWS,
  defaultRowDirection,
  snapshotPlant,
  FALLBACK_ROW_SPACING_CM,
} from '@/domain/layout/plantingPlan';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { changeRowPattern, splitPlanArea } from '@/domain/layout/rowPatternEdits';
import type { BedSuggestionState, SuggestionContext } from '@/features/advice/hooks/useBedSuggestions';
import { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';
import { catalogueError } from '@/features/catalogue/api/catalogueErrors';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { loadMulchCatalogue } from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import { loadSeedMixtures } from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { gardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import type { GardenStorageError } from '@/shared/errors/gardenErrors';
import { useUndoState } from '@/shared/hooks/useUndoState';
import { useI18n } from '@/shared/i18n/I18nProvider';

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
  error: string;
  setError: Dispatch<SetStateAction<string>>;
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
  resetFromBed: (next: Bed) => void;
  removeAllAreas: () => void;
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
}: {
  bed: Bed;
  userId: string;
  onSavePlan: (plans: BedPlans) => string | null;
  beforeLeaving: () => Promise<string | null>;
  onBack: () => void;
  suggestionContext?: SuggestionContext;
  gardenBeds?: readonly Bed[];
  initialAreaId?: string;
}): BedEditor {
  const { t } = useI18n();
  const [initial] = useState(() => areaPlanFromBed(bed));
  const edits = useUndoState<BedAreaPlan>(initial);
  const plan = edits.value,
    setPlan = edits.setValue;
  const [savedKey, setSavedKey] = useState(() => JSON.stringify(plan));
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initial.areas.find((area) => area.id === initialAreaId)?.id ?? null,
  );
  const [resizingId, setResizingId] = useState<string | null>(null);
  function selectArea(id: string | null) {
    if (id !== selectedId) setResizingId(null);
    setSelectedId(id);
  }
  const resizing = !!resizingId && resizingId === selectedId && plan.areas.some((area) => area.id === resizingId);
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [mixtures, setMixtures] = useState<readonly SeedMixture[]>([]);
  const [mulchCatalogue, setMulchCatalogue] = useState<MulchCatalogue | null>(null);
  const [loading, setLoading] = useState(true),
    [attempt, setAttempt] = useState(0),
    [error, setError] = useState('');
  const [referenceError, setReferenceError] = useState<GardenStorageError | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false),
    [leaving, setLeaving] = useState(false);
  const busy = useRef(false),
    lastAutoAttempt = useRef<string | null>(null);
  const [suggestionTarget, setSuggestionTarget] = useState<{ areaId: string; componentId: string } | null>(null);
  const selected = plan.areas.find((area) => area.id === selectedId);
  const mixedPattern = selected?.kind === 'rows' && selected.pattern.kind !== 'single' ? selected.pattern : undefined;
  const suggestionComponentId = mixedPattern
    ? suggestionTarget?.areaId === selectedId &&
      mixedPattern.entries.some((entry) => entry.id === suggestionTarget.componentId)
      ? suggestionTarget.componentId
      : mixedPattern.entries[0].id
    : null;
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
  const draftKey = JSON.stringify(plan),
    dirty = draftKey !== savedKey;
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setReferenceError(null);
    void Promise.allSettled([loadCatalogue(userId), loadSeedMixtures(), loadMulchCatalogue(userId)]).then(
      ([plants, seeds, mulch]) => {
        if (!alive) return;
        if (plants.status === 'fulfilled') setCatalogue(plants.value);
        if (seeds.status === 'fulfilled') setMixtures(seeds.value);
        if (mulch.status === 'fulfilled') setMulchCatalogue(mulch.value);
        const failure = [plants, seeds, mulch].find((result) => result.status === 'rejected');
        if (failure?.status === 'rejected') setReferenceError(catalogueError(failure.reason));
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
  }, [userId, attempt]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    if (!dirty || validation || lastAutoAttempt.current === draftKey) return;
    lastAutoAttempt.current = draftKey;
    const problem = onSavePlan({ areaPlan: plan });
    setError(problem ?? '');
    if (!problem) setSavedKey(draftKey);
  });
  function updateArea(id: string, values: Partial<PlanArea>) {
    setPlan((current) => ({
      ...current,
      areas: current.areas.map((area) => (area.id === id ? ({ ...area, ...values } as PlanArea) : area)),
    }));
  }
  function bounds(id: string, next: BedBounds) {
    const areas = resizePlanAreas(plan, id, next, bed);
    if (!areas) return t('editor.areaPositionBlocked');
    setPlan({ ...plan, areas });
    return null;
  }
  function plantFor(key: string) {
    const cultivar = key.startsWith('cultivar:')
      ? catalogue?.cultivars?.find((item) => item.id === key.slice(9))
      : undefined;
    const crop = catalogue?.plants.find((item) => item.id === (cultivar?.plantTypeId ?? key));
    return crop && catalogue ? snapshotPlant(crop, catalogue, cultivar) : undefined;
  }
  function choosePlant(key: string) {
    if (!selected) return;
    if (key.startsWith('mixture:')) {
      if (selected.kind !== 'broadcast' || selected.purpose !== 'green_manure') return;
      const mixture = mixtures.find((item) => item.id === key.slice(8));
      if (mixture && catalogue) {
        try {
          updateArea(selected.id, {
            sowing: { kind: 'mixture', mixture: snapshotSeedMixture(mixture, catalogue, t) },
            densityUnit: 'g_m2',
            density: selected.density,
          });
        } catch (problem) {
          setError((problem as Error).message);
        }
      }
      return;
    }
    if (selected.purpose === 'green_manure') return;
    const plant = plantFor(key);
    if (!plant) return;
    if (selected.kind === 'broadcast')
      updateArea(selected.id, {
        sowing: { kind: 'crop', plant },
        ...(selected.sowing.kind === 'mixture' ? { density: 0, densityUnit: 'g_m2' as const } : {}),
      });
    if (selected.kind === 'rows') {
      if (selected.pattern.kind !== 'single') return;
      updateArea(selected.id, {
        pattern: { kind: 'single', plant, plantSpacingCm: plant.plantSpacingCm ?? 0 },
        rowSpacingCm: plant.rowSpacingCm ?? (selected.rowCount != null ? FALLBACK_ROW_SPACING_CM : 0),
      });
    }
  }
  function applySuggestion(suggestion: PlantingSuggestion, areaId = selected?.id, componentId = suggestionComponentId) {
    const target = plan.areas.find((area) => area.id === areaId);
    if (!target || target.id !== suggestion.areaId) return;
    const action = suggestion.action;
    if (target.kind === 'rows' && target.pattern.kind !== 'single') {
      if (
        !action ||
        action.purpose !== 'crop' ||
        !action.componentId ||
        action.componentId !== componentId ||
        action.planKey !== JSON.stringify(plan)
      ) {
        setError(t('suggestions.staleComponent'));
        return;
      }
      const plant = plantFor(action.selectionKey);
      if (!plant) {
        setError(t('suggestions.staleComponent'));
        return;
      }
      const replacement = replacePatternCrop(plan, bed, { areaId: target.id, componentId: action.componentId, plant });
      if (replacement.issue) {
        setError(t(replacement.issue));
        return;
      }
      setError('');
      setPlan(replacement.plan);
      return;
    }
    if (action?.componentId) {
      setError(t('suggestions.staleComponent'));
      return;
    }
    if (!action) return;
    const base = {
      id: target.id,
      name: target.name,
      xCm: target.xCm,
      yCm: target.yCm,
      widthCm: target.widthCm,
      lengthCm: target.lengthCm,
      mulch: target.mulch,
      ...(target.groundWork ? { groundWork: target.groundWork } : {}),
    };
    let next: PlanArea;
    if (action.purpose === 'green_manure') {
      const mixture = mixtures.find((m) => `mixture:${m.id}` === action.selectionKey);
      if (!mixture || !catalogue) return;
      try {
        next = {
          ...base,
          kind: 'broadcast',
          purpose: 'green_manure',
          sowing: { kind: 'mixture', mixture: snapshotSeedMixture(mixture, catalogue, t) },
          density: 0,
          densityUnit: 'g_m2',
        };
      } catch (problem) {
        setError((problem as Error).message);
        return;
      }
    } else {
      const plant = plantFor(action.selectionKey);
      if (!plant) return;
      if (target.kind === 'broadcast') {
        next = {
          ...base,
          kind: 'broadcast',
          purpose: 'crop',
          sowing: { kind: 'crop', plant },
          density: target.sowing.kind === 'crop' ? target.density : 0,
          densityUnit: 'g_m2',
        };
      } else {
        const row = {
          ...base,
          kind: 'rows' as const,
          purpose: 'crop' as const,
          rowSpacingCm: plant.rowSpacingCm ?? (target.kind === 'rows' ? target.rowSpacingCm : FALLBACK_ROW_SPACING_CM),
          rowDirection: target.kind === 'rows' ? target.rowDirection : defaultRowDirection(bed),
          rowCount: target.kind === 'rows' ? target.rowCount : DEFAULT_AREA_ROWS,
          ...(target.kind === 'rows' && target.clearancesCm !== undefined ? { clearancesCm: target.clearancesCm } : {}),
        };
        next = {
          ...row,
          rowDirection: row.rowDirection ?? defaultRowDirection(bed),
          rowCount: row.rowCount ?? null,
          pattern: { kind: 'single', plant, plantSpacingCm: plant.plantSpacingCm ?? 0 },
        };
      }
    }
    setError('');
    setPlan((current) => ({ ...current, areas: current.areas.map((a) => (a.id === target.id ? next : a)) }));
  }
  function changeKind(kind: AreaKind, purpose: AreaPurpose = selected?.purpose ?? 'crop', retainedId?: string) {
    if (!selected || (selected.kind === kind && selected.purpose === purpose)) return;
    if (kind === 'rows' && purpose !== 'crop') return;
    const base = {
      id: selected.id,
      name: selected.name,
      xCm: selected.xCm,
      yCm: selected.yCm,
      widthCm: selected.widthCm,
      lengthCm: selected.lengthCm,
      purpose,
      mulch: selected.mulch,
    };
    let next: PlanArea;
    const plant =
      selected.kind === 'rows'
        ? (
            patternComponents(selected.pattern).find((entry) => entry.id === retainedId) ??
            patternComponents(selected.pattern)[0]
          ).plant
        : selected.kind === 'broadcast' && selected.sowing.kind === 'crop'
          ? selected.sowing.plant
          : plantFor(catalogue?.plants[0]?.id ?? '');
    if (kind === 'rows') {
      if (!plant) {
        setError(t('editor.addCropForRows'));
        return;
      }
      next = {
        ...base,
        kind,
        rowSpacingCm: plant.rowSpacingCm ?? FALLBACK_ROW_SPACING_CM,
        rowDirection: defaultRowDirection(bed),
        rowCount: DEFAULT_AREA_ROWS,
        pattern: { kind: 'single', plant, plantSpacingCm: plant.plantSpacingCm ?? 0 },
      };
    } else {
      if (!plant) {
        setError(t('editor.addCropForBroadcast'));
        return;
      }
      const sowing: SeedSelection = { kind: 'crop', plant };
      next = { ...base, kind, sowing, density: 0, densityUnit: 'g_m2' };
    }
    setError('');
    setPlan((current) => ({ ...current, areas: current.areas.map((area) => (area.id === selected.id ? next : area)) }));
  }
  function mixtureSelection() {
    return mixtures[0] && catalogue
      ? { kind: 'mixture' as const, mixture: snapshotSeedMixture(mixtures[0], catalogue, t) }
      : emptyMixtureSelection();
  }
  function changePurpose(purpose: AreaPurpose) {
    if (!selected) return;
    if (purpose !== 'green_manure') {
      if (selected.kind === 'broadcast' && selected.sowing.kind === 'mixture') {
        const plant = plantFor(catalogue?.plants[0]?.id ?? '');
        if (!plant) {
          setError(t('editor.addCropForHarvest'));
          return;
        }
        updateArea(selected.id, { purpose, sowing: { kind: 'crop', plant }, density: 0, densityUnit: 'g_m2' });
      } else updateArea(selected.id, { purpose });
      setError('');
      return;
    }
    const { id, name, xCm, yCm, widthCm, lengthCm, mulch } = selected;
    try {
      const existing = selected.kind === 'broadcast' && selected.sowing.kind === 'mixture' ? selected : undefined;
      const next: PlanArea = {
        id,
        name,
        xCm,
        yCm,
        widthCm,
        lengthCm,
        mulch,
        purpose,
        kind: 'broadcast',
        sowing: existing?.sowing ?? mixtureSelection(),
        density: existing?.density ?? 0,
        densityUnit: 'g_m2',
      };
      setError('');
      setPlan((current) => ({ ...current, areas: current.areas.map((area) => (area.id === id ? next : area)) }));
    } catch (problem) {
      setError((problem as Error).message);
    }
  }
  function addArea() {
    setError('');
    if (plan.areas.length >= MAX_AREAS) return false;
    const position = freeArea(bed, plan.areas);
    if (!position) {
      setError(t('editor.noAreaSpace'));
      return false;
    }
    const base = { ...position, id: crypto.randomUUID(), name: '', purpose: 'crop' as const, mulch: [] };
    const plant = plantFor(catalogue?.plants[0]?.id ?? '');
    let area: PlanArea;
    if (plant)
      area = {
        ...base,
        kind: 'rows',
        rowSpacingCm: plant.rowSpacingCm ?? FALLBACK_ROW_SPACING_CM,
        rowDirection: defaultRowDirection(bed),
        rowCount: DEFAULT_AREA_ROWS,
        pattern: { kind: 'single', plant, plantSpacingCm: plant.plantSpacingCm ?? 0 },
      };
    else if (mixtures[0] && catalogue) {
      try {
        area = {
          ...base,
          purpose: 'green_manure',
          kind: 'broadcast',
          sowing: { kind: 'mixture', mixture: snapshotSeedMixture(mixtures[0], catalogue, t) },
          density: 0,
          densityUnit: 'g_m2',
        };
      } catch (problem) {
        setError((problem as Error).message);
        return false;
      }
    } else {
      setError(loading ? t('editor.loadingReferences') : t('editor.addReferenceForArea'));
      return false;
    }
    setPlan({ ...plan, areas: [...plan.areas, area] });
    setSelectedId(area.id);
    setResizingId(area.id);
    return true;
  }
  function splitSelected() {
    setResizingId(null);
    if (!selected || plan.areas.length >= MAX_AREAS) return;
    const result = splitPlanArea(plan, selected.id, bed, t);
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
  function removeSelected() {
    setResizingId(null);
    const areas = plan.areas.filter((area) => area.id !== selectedId);
    setPlan({ ...plan, areas });
    setSelectedId(null);
    setError('');
  }
  function removeAllAreas() {
    setResizingId(null);
    lastAutoAttempt.current = null;
    setPlan((current) => ({ ...current, areas: [] }));
    setSelectedId(null);
    setError('');
  }
  function addLayer() {
    const material = mulchCatalogue?.types.find((item) => item.available !== false);
    if (selected && material && selected.mulch.length < 8)
      updateArea(selected.id, {
        mulch: [...selected.mulch, { id: crypto.randomUUID(), material: snapshotMulchMaterial(material) }],
      });
  }
  function updateLayer(id: string, update: (layer: MulchLayer) => MulchLayer) {
    if (!selected) return;
    const mulch = selected.mulch.map((layer) => (layer.id === id ? update(layer) : layer));
    if (mulch.some((layer, index) => layer !== selected.mulch[index])) updateArea(selected.id, { mulch });
  }
  function chooseMaterial(id: string, materialId: string) {
    const material = mulchCatalogue?.types.find((item) => item.id === materialId && item.available !== false);
    if (material)
      updateLayer(id, (layer) =>
        layer.material.id === materialId ? layer : { id: layer.id, material: snapshotMulchMaterial(material) },
      );
  }
  function setLayerMeasurement(id: string, field: 'depthCm' | 'weightPerUnit', value: number | undefined) {
    updateLayer(id, (layer) => {
      if (layer[field] === value) return layer;
      const next = { ...layer };
      if (value === undefined) delete next[field];
      else next[field] = value;
      return next;
    });
  }
  function useCatalogueLayerSettings(id: string) {
    updateLayer(id, (layer) => {
      const current = mulchCatalogue?.types.find((item) => item.id === layer.material.id && item.available !== false);
      const settings = current && mulchEstimateSettings(current);
      if (!settings) return layer;
      const {
        depthCm,
        weightPerUnit,
        material: { defaultDepthCm: _default, ...material },
        ...rest
      } = layer;
      return {
        ...rest,
        material: { ...material, ...settings },
        ...(settings.estimateMode === 'bulk' && depthCm !== undefined && { depthCm }),
        ...(settings.estimateMode === mulchEstimateSettings(layer.material)?.estimateMode &&
          weightPerUnit !== undefined && { weightPerUnit }),
      };
    });
  }
  function removeLayer(id: string) {
    if (selected) updateArea(selected.id, { mulch: selected.mulch.filter((layer) => layer.id !== id) });
  }
  function reorderLayer(id: string, step: number) {
    if (!selected) return;
    const layers = [...selected.mulch],
      index = layers.findIndex((layer) => layer.id === id),
      target = index + step;
    if (index < 0 || target < 0 || target >= layers.length) return;
    [layers[index], layers[target]] = [layers[target], layers[index]];
    updateArea(selected.id, { mulch: layers });
  }
  function resetFromBed(next: Bed) {
    setResizingId(null);
    const value = areaPlanFromBed(next);
    edits.reset(value);
    setSelectedId(null);
    setSavedKey(JSON.stringify(value));
    lastAutoAttempt.current = null;
    setError('');
  }
  async function returnToGarden() {
    if (busy.current) return;
    busy.current = true;
    setLeaving(true);
    try {
      const problem = await beforeLeaving();
      if (problem) setError(problem);
      else onBack();
    } catch (problem) {
      setError(storageErrorText(gardenStorageError(problem), t));
    } finally {
      busy.current = false;
      setLeaving(false);
    }
  }
  function restoreEdit(next: BedAreaPlan | null) {
    if (!next) return;
    setResizingId(null);
    lastAutoAttempt.current = null;
    setSelectedId(next.areas.some((area) => area.id === selectedId) ? selectedId : null);
    setError('');
  }
  function discardDraft() {
    resetFromBed(bed);
  }
  function setGroundWork(areaId: string | undefined, work: readonly GroundWork[]) {
    const groundWork = work.length ? work : undefined;
    setPlan((current) =>
      areaId
        ? { ...current, areas: current.areas.map((area) => (area.id === areaId ? { ...area, groundWork } : area)) }
        : { ...current, groundWork },
    );
  }

  return {
    bed,
    userId,
    setGroundWork,
    draft: {
      plan,
      setPlan,
      selected,
      selectedId,
      setSelectedId: selectArea,
      catalogue,
      mixtures,
      loading,
      error: error || (referenceError ? storageErrorText(referenceError, t) : ''),
      setError,
      retry: () => setAttempt((value) => value + 1),
      updateArea,
      bounds,
      choosePlant,
      plantFor,
      changePattern: (kind: RowPattern['kind'], retainedId?: string) => {
        if (selected) {
          setPlan(changeRowPattern(plan, selected.id, kind, retainedId));
        }
      },
      changeKind,
      changePurpose,
      addArea,
      splitSelected,
      removeSelected,
    },
    resizing,
    setResizing: (active: boolean) => setResizingId(active ? selectedId : null),
    suggestionComponentId,
    selectSuggestionComponent: (componentId: string) => {
      if (selected && mixedPattern?.entries.some((entry) => entry.id === componentId))
        setSuggestionTarget({ areaId: selected.id, componentId });
    },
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
    leaving,
    confirmLeave,
    setConfirmLeave,
    mulchCatalogue,
    addLayer,
    chooseMaterial,
    setLayerMeasurement,
    useCatalogueLayerSettings,
    removeLayer,
    reorderLayer,
    canUndo: edits.canUndo,
    canRedo: edits.canRedo,
    undo: () => restoreEdit(edits.undo()),
    redo: () => restoreEdit(edits.redo()),
    back: () => {
      if (dirty) setConfirmLeave(true);
      else void returnToGarden();
    },
    discardAndBack: () => {
      discardDraft();
      setConfirmLeave(false);
      void returnToGarden();
    },
    discardDraft,
    resetFromBed,
    removeAllAreas,
  };
}
