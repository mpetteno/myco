import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { PlantingPreview } from '@/domain/layout/plantingGeometry';
import type { PlanCamera } from '@/features/layout-editor/camera/utils/planCamera';
import { AreaRowDistanceGuides } from '@/features/layout-editor/planting/components/AreaRowDistanceGuides';
import { BedAreaBoundaryMarks } from '@/features/layout-editor/planting/components/BedAreaBoundaryMarks';
import { PlantingMarks } from '@/features/layout-editor/planting/components/PlantingMarks';

type Props = {
  bed: Bed;
  plan: BedAreaPlan;
  preview: Pick<PlantingPreview, 'points' | 'rowGuides'>;
  view: PlanCamera;
  dark: boolean;
  /** The plants picked in the selected row area, while plants are being picked. */
  selection: { areaIndex: number; positions: ReadonlySet<string> } | undefined;
  /** The gaps of the selected row area; null draws no distance guides. */
  rowMeasurements: readonly AreaMeasurement[] | null;
};

export function AreaContentOverlay({ bed, plan, preview, view, dark, selection, rowMeasurements }: Props) {
  return (
    <>
      <BedAreaBoundaryMarks bed={{ ...bed, areaPlan: plan }} pixelsPerCm={view.pixelsPerCm} dark={dark} />
      <PlantingMarks
        dark={dark}
        points={preview.points}
        rowGuides={preview.rowGuides}
        pixelsPerCm={view.pixelsPerCm}
        showRows
        selection={selection}
      />
      {rowMeasurements && (
        <AreaRowDistanceGuides
          measurements={rowMeasurements}
          bed={bed}
          pixelsPerCm={view.pixelsPerCm}
          dark={dark}
          viewRotationDeg={view.rotationDeg}
        />
      )}
    </>
  );
}
