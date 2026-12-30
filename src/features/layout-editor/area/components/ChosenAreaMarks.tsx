import { Fragment } from 'react';
import { Rect } from 'react-konva';

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { CanvasCamera } from '@/features/canvas/utils/canvasCamera';
import { TurnMarks } from '@/features/layout-editor/planting/components/TurnMarks';
import { canvasPalette } from '@/shared/theme/canvasPalette';

import type { AreaCanvasSelection } from './AreaPlanCanvas';

type Props = {
  areas: readonly PlanArea[];
  /** The areas chosen, and whether the drawing says the turn of each plant. */
  chosen: Pick<AreaCanvasSelection, 'chosenIds' | 'showTurns'>;
  points: PlanPreview['points'];
  camera: CanvasCamera;
  dark: boolean;
};

// The line inside an area's edge, and the wider one under it that parts it from any mulch.
const LINE_PX = 4;
const HALO_PX = 8;

/**
 * The outline of each area chosen with others, over the mulch, which covers the outline of a selected
 * area; and the turns of every area, while they are chosen for that.
 */
export function ChosenAreaMarks({ areas, chosen, points, camera, dark }: Props) {
  const { chosenIds, showTurns } = chosen;
  const colors = canvasPalette(dark);
  const inset = HALO_PX / 2 / camera.pixelsPerCm;
  const outlines = areas
    .filter(({ id }) => chosenIds?.includes(id))
    .map(({ id, xCm, yCm, widthCm, lengthCm }) => {
      const box = {
        x: xCm + inset,
        y: yCm + inset,
        width: Math.max(0, widthCm - 2 * inset),
        height: Math.max(0, lengthCm - 2 * inset),
        strokeScaleEnabled: false,
        listening: false,
      };
      return (
        <Fragment key={id}>
          <Rect {...box} stroke={colors.chosenPlantHalo} strokeWidth={HALO_PX} />
          <Rect {...box} stroke={colors.chosenPlant} strokeWidth={LINE_PX} />
        </Fragment>
      );
    });
  return (
    <>
      {outlines}
      {showTurns &&
        areas.map(
          (area) =>
            area.kind === 'rows' && <TurnMarks key={area.id} area={area} points={points} camera={camera} dark={dark} />,
        )}
    </>
  );
}
