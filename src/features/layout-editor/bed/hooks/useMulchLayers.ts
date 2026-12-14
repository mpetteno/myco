/*
 * The mulch layers of the selected area: adding, choosing a material, measuring, reordering and
 * removing them. See docs/mulch.md, "Layers attached to an area".
 */

import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import { snapshotMulchMaterial } from '@/domain/catalogue/mulchCatalogue';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { mulchEstimateSettings } from '@/domain/layout/mulchEstimate';
import type { MulchLayer } from '@/domain/layout/mulchPlan';

/** The selected area, the materials on offer, and how an area changes. */
export type MulchLayerOptions = {
  readonly selected: PlanArea | undefined;
  readonly mulchCatalogue: MulchCatalogue | null;
  readonly updateArea: (id: string, values: Partial<PlanArea>) => void;
};

/** What the mulch fields can do to the selected area's layers. */
export type MulchLayerActions = {
  readonly addLayer: () => void;
  readonly chooseMaterial: (id: string, materialId: string) => void;
  readonly setLayerMeasurement: (id: string, field: 'depthCm' | 'weightPerUnit', value: number | undefined) => void;
  readonly useCatalogueLayerSettings: (id: string) => void;
  readonly removeLayer: (id: string) => void;
  readonly reorderLayer: (id: string, step: number) => void;
};

/** Changes the selected area's layers; an area takes at most eight. */
export function useMulchLayers({ selected, mulchCatalogue, updateArea }: MulchLayerOptions): MulchLayerActions {
  function available(id: string) {
    return mulchCatalogue?.types.find((item) => item.id === id && item.available !== false);
  }
  function updateLayer(id: string, update: (layer: MulchLayer) => MulchLayer) {
    if (!selected) return;
    const mulch = selected.mulch.map((layer) => (layer.id === id ? update(layer) : layer));
    if (mulch.some((layer, index) => layer !== selected.mulch[index])) updateArea(selected.id, { mulch });
  }
  function addLayer() {
    const material = mulchCatalogue?.types.find((item) => item.available !== false);
    if (selected && material && selected.mulch.length < 8)
      updateArea(selected.id, {
        mulch: [...selected.mulch, { id: crypto.randomUUID(), material: snapshotMulchMaterial(material) }],
      });
  }
  function chooseMaterial(id: string, materialId: string) {
    const material = available(materialId);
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
    updateLayer(id, (layer) => catalogueSettings(layer, available(layer.material.id)));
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

  return { addLayer, chooseMaterial, setLayerMeasurement, useCatalogueLayerSettings, removeLayer, reorderLayer };
}

// The layer with the catalogue's current settings for its material, keeping the measurements
// that still fit how the material is estimated.
function catalogueSettings(layer: MulchLayer, current: MulchCatalogue['types'][number] | undefined): MulchLayer {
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
}
