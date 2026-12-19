/*
 * What a recorded bed drawn read-only holds, for the page's bed and the preview's: the camera,
 * the area plan with its plants, and the area picked, with its plants counted and what a recorded
 * transplant set in it. The page's shell adds the outcome mode and its panel; the preview's, the
 * area aside.
 */

import { useState } from 'react';

import { emptyAreaPlan, rowAreas } from '@/domain/layout/areaPlan';
import type { BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import type { PlantingPreview } from '@/domain/layout/plantingGeometry';
import type { SeedbedChange, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';

import type { BedCamera } from './useBedCamera';
import { useBedCamera } from './useBedCamera';

/** The details of the picked area, as `RecordedAreaDetails` draws them. */
export type RecordedAreaShown = {
  readonly area: PlanArea;
  readonly counts?: PlantingPreview['counts'][number];
  readonly transplants?: readonly SeedbedChange[];
};

/** One recorded bed, read-only. */
export type RecordedBed = {
  readonly camera: BedCamera;
  readonly plan: BedAreaPlan;
  readonly selectedId: string | null;
  readonly area: PlanArea | undefined;
  readonly details: RecordedAreaShown | undefined;
  /** Picks an area, or none. */
  readonly select: (id: string | null) => void;
  /** Whether the area holds plants to pick. */
  readonly hasPlants: (id: string | null | undefined) => boolean;
  /** Whether the bed holds any plant. */
  readonly planted: boolean;
};

/** Holds one recorded bed, opened on `areaId` when the bed has it. */
export function useRecordedBed(bed: Bed, areaId: string | undefined, transplant?: SeedbedEvent): RecordedBed {
  const camera = useBedCamera();
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    areaId && bed.areaPlan?.areas.some((area) => area.id === areaId) ? areaId : null,
  );
  // The compiler keeps these while the bed stays the same.
  const plan = bed.areaPlan ?? emptyAreaPlan();
  const rows = rowAreas(bed.areaPlan);
  const planting = bed.areaPlan && rows.length ? previewPlanting(bed.areaPlan, bed) : undefined;
  const counts = (id: string | null | undefined) => planting?.counts[rows.findIndex((row) => row.id === id)];
  const area = plan.areas.find((item) => item.id === selectedId);
  return {
    camera,
    plan,
    selectedId,
    area,
    details: area && {
      area,
      counts: area.kind === 'rows' ? counts(area.id) : undefined,
      transplants: transplant?.changes.filter(
        (change) => change.area?.bedId === bed.id && change.area.areaId === area.id,
      ),
    },
    select: (id) => setSelectedId(id),
    hasPlants: (id) => !!id && !!counts(id)?.plants,
    planted: !!planting?.points.length,
  };
}
