import { Group, Line } from 'react-konva';

import { areaPlantNames } from '@/domain/catalogue/areaPlantNames';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { SizeCm } from '@/domain/layout/garden';
import type { CanvasCamera, CanvasSize } from '@/features/canvas/utils/canvasCamera';
import { planPoint, screenBox } from '@/features/canvas/utils/screenBox';
import { textWidthPx } from '@/features/canvas/utils/textWidth';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { areaNamePlaces } from '@/features/layout-editor/area/utils/areaNamePlaces';
import type { BedSelection } from '@/features/layout-editor/drawing/types/bedDrawing';
import { severalHeld } from '@/features/layout-editor/drawing/utils/severalHeld';
import { canvasPalette } from '@/shared/theme/canvasPalette';

import { AreaName } from './AreaName';

type Props = {
  areas: readonly PlanArea[];
  bed: SizeCm;
  camera: CanvasCamera;
  /** The size of the drawing, past whose edges no name is written. */
  size: CanvasSize;
  dark: boolean;
  selection: Omit<BedSelection, 'onSelect'> & { readonly onSelect: (id: string) => void };
};

/**
 * What grows in each area, on the bed's own drawing: a name outside the bed chooses its area. The
 * chosen area has a name only there, for inside it are its measurements.
 */
export function BedAreaNames({ areas, bed, camera, size, dark, selection }: Props) {
  const display = useCatalogueText();
  const { selectedId, chosenIds, onSelect, onSelectAlso } = selection;
  const surroundings = {
    bed: screenBox({ xCm: 0, yCm: 0, widthCm: bed.widthCm, lengthCm: bed.lengthCm }, camera),
    seen: { leftPx: -camera.xPx, topPx: -camera.yPx, ...size },
  };
  const named = areas.map((area, index) => ({
    id: area.id,
    box: screenBox(area, camera),
    names: areaPlantNames(area, display),
    number: String(index + 1),
  }));
  const places = areaNamePlaces(named, surroundings, textWidthPx);
  // The lines first, so that no name is under one.
  return (
    <>
      {[...places].map(
        ([id, { line }]) =>
          line && (
            <Line
              key={id}
              points={line.flatMap((point) => {
                const { xCm, yCm } = planPoint(point, camera);
                return [xCm, yCm];
              })}
              stroke={canvasPalette(dark).areaBoundary}
              strokeWidth={1 / camera.pixelsPerCm}
              listening={false}
            />
          ),
      )}
      {[...places].map(([id, { name, box, outside }]) => {
        const selected = id === selectedId;
        const chosen = selected || !!chosenIds?.includes(id);
        return (
          (outside || !selected) && (
            <Group
              key={id}
              listening={outside}
              onClick={(event) => {
                // A name is not the ground beside it: the drawing's own tap is not meant too.
                event.cancelBubble = true;
                if (onSelectAlso && severalHeld(event.evt)) onSelectAlso(id);
                else onSelect(id);
              }}
              onTap={(event) => {
                event.cancelBubble = true;
                onSelect(id);
              }}
            >
              <AreaName name={name} room={box} view={camera} dark={dark} selected={chosen} />
            </Group>
          )
        );
      })}
    </>
  );
}
