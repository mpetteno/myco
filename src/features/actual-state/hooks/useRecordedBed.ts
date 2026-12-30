/*
 * What a recorded bed drawn read-only holds, for the page's bed and the preview's: the camera,
 * the area plan with its plants, and the area picked, with its plants counted and what a recorded
 * transplant set in it. The page's shell adds the outcome mode and its panel; the preview's, the
 * area aside.
 */

import { useState } from 'react';

import { emptyAreaPlan } from '@/domain/layout/areaPlan';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlan } from '@/domain/layout/planPreview';
import type { AreaPreview } from '@/domain/layout/planPreview';
import { canHaveOutcome } from '@/domain/records/plantOutcomes';
import type { SeedbedCropTotals, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCameraHandle } from '@/features/canvas/hooks/useCameraControls';
import type { CameraControls } from '@/features/canvas/hooks/useCameraControls';

/** The details of the picked area, as `RecordedAreaDetails` draws them. */
export type RecordedAreaShown = {
  readonly area: PlanArea;
  readonly counts?: AreaPreview;
  readonly transplants?: readonly SeedbedCropTotals[];
};

/** One recorded bed, read-only. */
export type RecordedBed = {
  readonly camera: CameraControls;
  /** Turns pan off, as picking plants does. */
  readonly stopPanning: () => void;
  readonly plan: AreaPlan;
  readonly selectedId: string | null;
  readonly area: PlanArea | undefined;
  readonly details: RecordedAreaShown | undefined;
  /** Picks an area, or none. */
  readonly select: (id: string | null) => void;
  /** Whether the area holds plants to pick: living, or at the end of their cycle. */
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
  // The preview is kept for the bed's plan, so the area picked and the camera do not lay the
  // plants out again (about 18 ms for 20,000).
  const plan = bed.areaPlan ?? emptyAreaPlan();
  const planting = previewPlan(bed.areaPlan, bed);
  const counts = planting.areas;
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
    hasPlants: (id) => !!id && !!counts.get(id)?.points.some(canHaveOutcome),
    planted: !!planting.points.length,
  };
}
