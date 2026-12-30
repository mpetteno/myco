import { Group, Line } from 'react-konva';

import type { Bed } from '@/domain/layout/bed';
import { bedAlignments } from '@/domain/layout/bedAlignments';
import type { SizeCm } from '@/domain/layout/garden';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type BedAlignmentGuidesProps = {
  bed: Bed;
  beds: readonly Bed[];
  garden: SizeCm;
  pixelsPerCm: number;
  dark: boolean;
};

export function BedAlignmentGuides({ bed, beds, garden, pixelsPerCm, dark }: BedAlignmentGuidesProps) {
  const colors = canvasPalette(dark);
  return (
    <Group listening={false}>
      {bedAlignments(bed, garden, beds).map(({ axis, positionCm }) => (
        <Line
          key={`${axis}-${positionCm}`}
          points={
            axis === 'vertical'
              ? [positionCm, 0, positionCm, garden.lengthCm]
              : [0, positionCm, garden.widthCm, positionCm]
          }
          stroke={colors.alignment}
          strokeWidth={1.5 / pixelsPerCm}
          dash={[6 / pixelsPerCm, 4 / pixelsPerCm]}
        />
      ))}
    </Group>
  );
}
