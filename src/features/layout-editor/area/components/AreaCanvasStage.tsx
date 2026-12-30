import type Konva from 'konva';
import type { ReactNode, RefObject } from 'react';
import { Layer, Rect, Stage } from 'react-konva';

import type { SizeCm } from '@/domain/layout/garden';
import type { CanvasSize, CanvasCamera } from '@/features/canvas/utils/canvasCamera';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type Props = {
  stage: RefObject<Konva.Stage | null>;
  size: CanvasSize;
  camera: CanvasCamera;
  bed: SizeCm;
  dark: boolean;
  onTap: (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => void;
  /** The areas and their marks, drawn in bed centimetres over the soil. */
  children: ReactNode;
};

export function AreaCanvasStage({ stage, size, camera, bed, dark, onTap, children }: Props) {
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
      <Layer
        x={camera.xPx}
        y={camera.yPx}
        rotation={camera.rotationDeg}
        scaleX={camera.pixelsPerCm}
        scaleY={camera.pixelsPerCm}
      >
        <Rect
          width={bed.widthCm}
          height={bed.lengthCm}
          fill={colors.soil}
          stroke={colors.bedBorder}
          strokeWidth={1 / camera.pixelsPerCm}
          listening={false}
        />
        {children}
      </Layer>
    </Stage>
  );
}
