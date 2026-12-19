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
import { useCameraHandle } from '@/features/canvas/hooks/useCanvasCamera';
import type { CanvasCamera } from '@/features/canvas/hooks/useCanvasCamera';

/** The details of the picked area, as `RecordedAreaDetails` draws them. */
export type RecordedAreaShown = {
  readonly area: PlanArea;
  readonly counts?: PlantingPreview['counts'][number];
  readonly transplants?: readonly SeedbedChange[];
};

/** One recorded bed, read-only. */
export type RecordedBed = {
  readonly camera: CanvasCamera;
  /** Turns pan off, as picking plants does. */
  readonly stopPanning: () => void;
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
  const handle = useCameraHandle();
  const [panning, setPanning] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    areaId && bed.areaPlan?.areas.some((area) => area.id === areaId) ? areaId : null,
  );
  // The compiler keeps these while the bed stays the same: drawing the bed's plants takes about
  // 18 ms for 20,000 of them. The counts are a `Map` made here, read with no function around
  // them, so the compiler knows that the area picked and the camera leave them unchanged.
  const plan = bed.areaPlan ?? emptyAreaPlan();
  const rows = rowAreas(bed.areaPlan);
  const planting = bed.areaPlan && rows.length ? previewPlanting(bed.areaPlan, bed) : undefined;
  const counts = new Map(rows.map((row, index) => [row.id, planting?.counts[index]]));
  const area = plan.areas.find((item) => item.id === selectedId);
  return {
    camera: { handle, panning, togglePan: () => setPanning(!panning) },
    stopPanning: () => setPanning(false),
    plan,
    selectedId,
    area,
    details: area && {
      area,
      counts: area.kind === 'rows' ? counts.get(area.id) : undefined,
      transplants: transplant?.changes.filter(
        (change) => change.area?.bedId === bed.id && change.area.areaId === area.id,
      ),
    },
    select: (id) => setSelectedId(id),
    hasPlants: (id) => !!id && !!counts.get(id)?.plants,
    planted: !!planting?.points.length,
  };
}
