import { useMemo } from 'react';
import { Shape } from 'react-konva';

import { GRID_SIZE_CM } from '@/domain/layout/garden';
import type { SizeCm } from '@/domain/layout/garden';
import { useToday } from '@/shared/hooks/useToday';
import type { EditorContext } from '@/shared/navigation/address';
import { canvasPalette } from '@/shared/theme/canvasPalette';
import { seasonOf } from '@/shared/units/seasons';

type GardenGridProps = SizeCm & {
  pixelsPerCm: number;
  dark: boolean;
  surface?: EditorContext;
};

/** The grid of a garden, on ground of the colour it has in the season of today, or the grid alone over a bed. */
export function GardenGrid({ widthCm, lengthCm, pixelsPerCm, dark, surface = 'garden' }: GardenGridProps) {
  const season = seasonOf(useToday());
  // Kept by hand: the tile is a canvas, drawn once for each scale, theme, surface and season.
  const tile = useMemo(() => {
    const colors = canvasPalette(dark);
    // A repeating tile keeps the grid cheap even for large gardens.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    // Without a 2D context the canvas draws nothing at all, the tile included.
    if (!context) return canvas;
    if (surface === 'garden') {
      context.fillStyle = colors.garden[season];
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.strokeStyle = surface === 'bed' ? colors.soilGrid : colors.gardenGrid;
    context.lineWidth = Math.min(16, (0.6 * canvas.width) / (GRID_SIZE_CM * pixelsPerCm));
    context.strokeRect(0, 0, canvas.width, canvas.height);
    return canvas;
  }, [pixelsPerCm, dark, surface, season]);

  return (
    <Shape
      width={widthCm}
      height={lengthCm}
      listening={false}
      sceneFunc={(context) => {
        const pattern = context.createPattern(tile, 'repeat');
        if (!pattern) return;
        pattern.setTransform(new DOMMatrix().scale(GRID_SIZE_CM / tile.width));
        context.setAttr('fillStyle', pattern);
        context.fillRect(0, 0, widthCm, lengthCm);
      }}
    />
  );
}
