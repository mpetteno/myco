import { Shape } from 'react-konva';

import type { Bed } from '@/domain/layout/bed';
import { bedAreaBoundaries } from '@/domain/layout/bedAreaBoundaries';
import { canvasPalette } from '@/shared/theme/canvasPalette';

export function BedAreaBoundaryMarks({ bed, pixelsPerCm, dark }: { bed: Bed; pixelsPerCm: number; dark: boolean }) {
  const segments = bedAreaBoundaries(bed);
  return segments.length ? (
    <Shape
      listening={false}
      sceneFunc={(context) => {
        context.save();
        context.beginPath();
        for (const [x1, y1, x2, y2] of segments) {
          context.moveTo(x1, y1);
          context.lineTo(x2, y2);
        }
        context.strokeStyle = canvasPalette(dark).areaBoundary;
        context.lineWidth = 1.25 / pixelsPerCm;
        context.setLineDash([]);
        context.stroke();
        context.restore();
      }}
    />
  ) : null;
}
