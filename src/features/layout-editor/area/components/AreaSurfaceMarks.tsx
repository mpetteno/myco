import { Rect } from 'react-konva';

import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import { canvasPalette } from '@/shared/theme/canvasPalette';

export function AreaSurfaceMarks({
  plan,
  pixelsPerCm,
  dark,
}: {
  plan?: BedAreaPlan;
  pixelsPerCm: number;
  dark: boolean;
}) {
  const palette = canvasPalette(dark);
  return (
    <>
      {plan?.areas
        .filter((area) => area.kind === 'broadcast')
        .map((area) => (
          <Rect
            key={area.id}
            x={area.xCm}
            y={area.yCm}
            width={area.widthCm}
            height={area.lengthCm}
            fill={area.purpose === 'green_manure' ? palette.greenManureSurface : palette.sownSurface}
            opacity={0.25}
            stroke={palette.sownOutline}
            strokeWidth={1 / pixelsPerCm}
            dash={[4 / pixelsPerCm, 4 / pixelsPerCm]}
            listening={false}
          />
        ))}
    </>
  );
}
