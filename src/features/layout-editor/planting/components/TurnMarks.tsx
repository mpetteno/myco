import { Group, Text } from 'react-konva';

import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import { areaTurns } from '@/domain/layout/succession';
import type { CanvasCamera } from '@/features/canvas/utils/canvasCamera';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type Props = {
  area: PatternRowArea;
  points: readonly PatternPoint[];
  camera: CanvasCamera;
  dark: boolean;
};

const WIDTH_PX = 24,
  HEIGHT_PX = 12,
  GAP_PX = 4;

/** Writes above each plant of an area the turn it is planted in. */
export function TurnMarks({ area, points, camera: { pixelsPerCm, rotationDeg }, dark }: Props) {
  // Edged in the colour of the labels, to be read on a dark mulch too.
  const { label, labelText } = canvasPalette(dark);
  const turns = areaTurns(points, area);
  return (
    <Group listening={false}>
      {turns.flatMap((plants, turn) =>
        plants.map((point) => (
          <Text
            key={point.positionId}
            x={point.xCm}
            y={point.yCm}
            rotation={-rotationDeg}
            offsetX={WIDTH_PX / 2 / pixelsPerCm}
            offsetY={(HEIGHT_PX + GAP_PX) / pixelsPerCm}
            width={WIDTH_PX / pixelsPerCm}
            height={HEIGHT_PX / pixelsPerCm}
            text={String(turn + 1)}
            fontSize={11 / pixelsPerCm}
            fontStyle="bold"
            fontFamily="system-ui, sans-serif"
            fill={labelText}
            stroke={label}
            strokeWidth={3 / pixelsPerCm}
            lineJoin="round"
            fillAfterStrokeEnabled
            align="center"
            verticalAlign="middle"
            wrap="none"
          />
        )),
      )}
    </Group>
  );
}
