import type Konva from 'konva';
import type { ReactNode, RefObject } from 'react';
import { Layer, Rect, Stage } from 'react-konva';

import type { SizeCm } from '@/domain/layout/garden';
import type { CanvasCamera, CanvasSize } from '@/features/canvas/utils/canvasCamera';
import { GardenGrid } from '@/features/layout-editor/drawing/components/GardenGrid';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type Props = {
  stage: RefObject<Konva.Stage | null>;
  size: CanvasSize;
  camera: CanvasCamera;
  garden: SizeCm;
  dark: boolean;
  /** The classes of the pointer over the drawing: a hand where a drag moves something. */
  cursor: string;
  /** A tap on the ground, beside every bed and composter. */
  onTapGround: () => void;
  /** The beds, the composters and their guides, drawn in garden centimetres over the grid. */
  children: ReactNode;
};

/** The garden's ground as the camera shows it: its grid and its border, under what stands in it. */
export function GardenCanvasStage({ stage, size, camera, garden, dark, cursor, onTapGround, children }: Props) {
  const colors = canvasPalette(dark);
  const tap = (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    if (event.target === event.target.getStage()) onTapGround();
  };
  return (
    <Stage
      ref={stage}
      width={size.widthPx}
      height={size.heightPx}
      className={`touch-none select-none ${cursor}`}
      onClick={tap}
      onTap={tap}
    >
      <Layer
        x={camera.xPx}
        y={camera.yPx}
        rotation={camera.rotationDeg}
        scaleX={camera.pixelsPerCm}
        scaleY={camera.pixelsPerCm}
      >
        <GardenGrid {...garden} pixelsPerCm={camera.pixelsPerCm} dark={dark} />
        <Rect
          width={garden.widthCm}
          height={garden.lengthCm}
          stroke={colors.gardenBorder}
          strokeWidth={1.5}
          strokeScaleEnabled={false}
          listening={false}
        />
        {children}
      </Layer>
    </Stage>
  );
}
