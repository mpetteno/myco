import type Konva from 'konva';
import type { ReactNode, RefObject } from 'react';
import { Layer, Rect, Stage } from 'react-konva';

import type { SizeCm } from '@/domain/layout/garden';
import type { CanvasSize, PlanCamera } from '@/features/canvas/utils/planCamera';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type Props = {
  stage: RefObject<Konva.Stage | null>;
  size: CanvasSize;
  view: PlanCamera;
  bed: SizeCm;
  dark: boolean;
  onTap: (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void;
  /** The areas and their marks, drawn in bed centimetres over the soil. */
  children: ReactNode;
};

export function AreaCanvasStage({ stage, size, view, bed, dark, onTap, children }: Props) {
  const colors = canvasPalette(dark);
  return (
    <Stage
      ref={stage}
      width={size.widthPx}
      height={size.heightPx}
      className="touch-none select-none"
      onClick={onTap}
      onTap={onTap}
    >
      <Layer x={view.xPx} y={view.yPx} rotation={view.rotationDeg} scaleX={view.pixelsPerCm} scaleY={view.pixelsPerCm}>
        <Rect
          width={bed.widthCm}
          height={bed.lengthCm}
          fill={colors.soil}
          stroke={colors.bedBorder}
          strokeWidth={1 / view.pixelsPerCm}
          listening={false}
        />
        {children}
      </Layer>
    </Stage>
  );
}
