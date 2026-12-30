/*
 * The edits of a stack of mulch layers, bottom to top: the selected area's, or the one entered for
 * several areas. An edit that changes nothing says nothing. See docs/mulch.md, "Layers attached to an area".
 */

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { snapshotMulchMaterial } from '@/domain/catalogue/mulchCatalogue';
import { catalogueLayerUpdate, MAX_MULCH_LAYERS, withMeasurement } from '@/domain/layout/mulchPlan';
import type { MulchAmountField, MulchLayer } from '@/domain/layout/mulchPlan';

/** What the mulch fields can do to the layers they show. */
export type MulchLayerActions = {
  readonly addLayer: () => void;
  readonly chooseMaterial: (id: string, materialId: string) => void;
  readonly setLayerMeasurement: (id: string, field: MulchAmountField, value: number | undefined) => void;
  readonly adoptCatalogueSettings: (id: string) => void;
  readonly removeLayer: (id: string) => void;
  readonly reorderLayer: (id: string, step: number) => void;
};

/** The edits of `layers` with the materials on offer; at most eight layers. */
export function mulchLayerActions(
  layers: readonly MulchLayer[],
  available: ReadonlyMap<string, MulchType>,
  onChange: (layers: readonly MulchLayer[]) => void,
): MulchLayerActions {
  function updateLayer(id: string, update: (layer: MulchLayer) => MulchLayer) {
    const next = layers.map((layer) => (layer.id === id ? update(layer) : layer));
    if (next.some((layer, index) => layer !== layers[index])) onChange(next);
  }
  function addLayer() {
    const [material] = available.values();
    if (material && layers.length < MAX_MULCH_LAYERS)
      onChange([...layers, { id: crypto.randomUUID(), material: snapshotMulchMaterial(material) }]);
  }
  function chooseMaterial(id: string, materialId: string) {
    const material = available.get(materialId);
    if (material)
      updateLayer(id, (layer) =>
        layer.material.id === materialId ? layer : { id: layer.id, material: snapshotMulchMaterial(material) },
      );
  }
  function reorderLayer(id: string, step: number) {
    const next = [...layers],
      index = next.findIndex((layer) => layer.id === id),
      target = index + step;
    if (index < 0 || target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }
  return {
    addLayer,
    chooseMaterial,
    setLayerMeasurement: (id, field, value) => updateLayer(id, (layer) => withMeasurement(layer, field, value)),
    adoptCatalogueSettings: (id) =>
      updateLayer(id, (layer) => catalogueLayerUpdate(layer, available.get(layer.material.id)) ?? layer),
    removeLayer: (id) => onChange(layers.filter((layer) => layer.id !== id)),
    reorderLayer,
  };
}
