import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { useCropColor } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';

/** The colour a crop has on the drawing, beside its name. */
export function CropDot({ crop }: { crop: CropSnapshot }) {
  const cropColor = useCropColor();
  return (
    <span
      aria-hidden="true"
      className="mt-1 h-3 w-3 shrink-0 rounded-full"
      style={{ backgroundColor: cropColor(crop) }}
    />
  );
}
