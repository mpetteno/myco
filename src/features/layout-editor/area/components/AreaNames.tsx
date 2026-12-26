import { Group } from 'react-konva';

import { areaPlantNames } from '@/domain/catalogue/areaPlantNames';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { SizeCm } from '@/domain/layout/garden';
import { screenBox } from '@/features/canvas/utils/screenBox';
import type { ScreenBox, ScreenView } from '@/features/canvas/utils/screenBox';
import { textWidthPx } from '@/features/canvas/utils/textWidth';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { fittedAreaName } from '@/features/layout-editor/area/utils/fittedAreaName';
import { BED_NAME_HEIGHT_PX } from '@/features/layout-editor/drawing/utils/bedNamePlaces';
import type { BedNamePlace } from '@/features/layout-editor/drawing/utils/bedNamePlaces';

import { AreaName } from './AreaName';

type Props = {
  areas: readonly PlanArea[];
  /** The bed the areas are in, whose corner the drawing starts from. */
  bed: SizeCm;
  view: ScreenView;
  dark: boolean;
  /** An area drawn without its name: the chosen one, whose measurements take its place. */
  hiddenId?: string | null;
  /** Whether an area with no room for a name shows its number in the bed. */
  numbered?: boolean;
  /** The edge along whose inside the bed's own name is drawn, which the names keep clear of. */
  bedNameInside?: BedNamePlace['inside'];
};

// Kept between a name and its area's border, so names of areas side by side stay apart.
const MARGIN_PX = 2;

/** What grows in each area, written in the middle of it and never past its border. */
export function AreaNames({ areas, bed, view, dark, hiddenId = null, numbered = false, bedNameInside = null }: Props) {
  const display = useCatalogueText();
  const whole = screenBox({ xCm: 0, yCm: 0, widthCm: bed.widthCm, lengthCm: bed.lengthCm }, view);
  return (
    <Group listening={false}>
      {areas.map((area, index) => {
        if (area.id === hiddenId) return null;
        const room = roomFor(screenBox(area, view), whole, bedNameInside);
        const name = fittedAreaName(
          areaPlantNames(area, display),
          room,
          textWidthPx,
          numbered ? String(index + 1) : undefined,
        );
        return name && <AreaName key={area.id} name={name} room={room} view={view} dark={dark} />;
      })}
    </Group>
  );
}

// The part of an area a name may take: within its border, and out of the strip the bed's own name has.
function roomFor(area: ScreenBox, bed: ScreenBox, bedNameInside: BedNamePlace['inside']): ScreenBox {
  const leftPx = Math.max(area.leftPx, bed.leftPx + (bedNameInside === 'left' ? BED_NAME_HEIGHT_PX : 0)) + MARGIN_PX;
  const topPx = Math.max(area.topPx, bed.topPx + (bedNameInside === 'top' ? BED_NAME_HEIGHT_PX : 0)) + MARGIN_PX;
  return {
    leftPx,
    topPx,
    widthPx: area.leftPx + area.widthPx - MARGIN_PX - leftPx,
    heightPx: area.topPx + area.heightPx - MARGIN_PX - topPx,
  };
}
