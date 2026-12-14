import { canvasPalette } from '@/shared/theme/canvasPalette';

export const mixedCropColor = (index: number, dark: boolean): string => {
  const colors = canvasPalette(dark).mixedPlants;
  if (index < colors.length) return colors[index];
  // Continue beyond the named palette instead of reusing a colour every eight crops.
  const hue = ((index - colors.length) * 137.50776405 + 25) % 360;
  const saturation = 38 + (index % 3) * 6;
  const lightness = dark ? 74 + (index % 2) * 4 : 24 + (index % 2) * 3;
  return `hsl(${hue.toFixed(5)} ${saturation}% ${lightness}%)`;
};
