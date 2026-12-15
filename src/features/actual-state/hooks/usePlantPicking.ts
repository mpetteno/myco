/*
 * Which plants of a recorded bed are picked for an outcome: the area, its positions and the crop
 * shortcut. A new layout clears the picked positions. See docs/activities.md, "Record pickings,
 * harvests and plant losses".
 */

import { useMemo, useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { OutcomeLayout } from '@/domain/records/plantOutcomes';
import { outcomeLayout } from '@/domain/records/plantOutcomes';
import { useChanged } from '@/shared/hooks/useChanged';

/** One crop of the picked area and the positions it holds. */
export type PickedCrop = { readonly plant: PlantSnapshot; readonly positions: string[] };

/** The picked plants and the ways to change them. */
export type PlantPicking = {
  readonly plantArea: string | undefined;
  readonly setPlantArea: (id: string | undefined) => void;
  readonly plantLayout: OutcomeLayout | undefined;
  readonly selectablePositions: readonly string[];
  readonly positions: readonly string[];
  readonly positionSet: ReadonlySet<string>;
  readonly setPositions: (update: readonly string[] | ((previous: readonly string[]) => readonly string[])) => void;
  readonly crops: ReadonlyMap<string, PickedCrop>;
  readonly selectedCropKey: string;
  readonly setSelectedCropKey: (key: string) => void;
  readonly selectedCrop: PickedCrop | undefined;
  readonly positionList: boolean;
  readonly setPositionList: (open: boolean) => void;
};

/** Holds the plants picked in one area of the bed; `layoutKey` names the recorded layout shown. */
export function usePlantPicking(bed: Bed, layoutKey: string | undefined): PlantPicking {
  const [plantArea, setPlantArea] = useState<string>();
  const [positions, setPositions] = useState<readonly string[]>([]);
  const [selectedCropKey, setSelectedCropKey] = useState('');
  const [positionList, setPositionList] = useState(false);
  const plantLayout = useMemo(() => (plantArea ? outcomeLayout(bed, plantArea) : undefined), [bed, plantArea]);
  const selectablePositions = useMemo(() => plantLayout?.points.map((point) => point.positionId) ?? [], [plantLayout]);
  const crops = useMemo(() => cropGroups(plantLayout), [plantLayout]);
  const positionSet = useMemo(() => new Set(positions), [positions]);

  if (useChanged([layoutKey])) {
    setPositions([]);
    setPositionList(false);
  }
  if (plantArea && !plantLayout?.points.length) setPlantArea(undefined);

  return {
    plantArea,
    setPlantArea,
    plantLayout,
    selectablePositions,
    positions,
    positionSet,
    setPositions,
    crops,
    selectedCropKey,
    setSelectedCropKey,
    selectedCrop: crops.get(selectedCropKey),
    positionList,
    setPositionList,
  };
}

// The area's positions grouped by crop, in the order the crops first appear.
function cropGroups(plantLayout: OutcomeLayout | undefined): Map<string, PickedCrop> {
  const groups = new Map<string, PickedCrop>();
  for (const point of plantLayout?.points ?? []) {
    const key = plantSelectionKey(point.plant);
    const group = groups.get(key) ?? { plant: point.plant, positions: [] };
    group.positions.push(point.positionId);
    groups.set(key, group);
  }
  return groups;
}
