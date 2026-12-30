import { Group, Text } from 'react-konva';

import type { PointCm } from '@/domain/layout/geometry';
import type { CanvasCamera } from '@/features/canvas/utils/canvasCamera';
import { planPoint } from '@/features/canvas/utils/screenBox';
import type { ScreenBox } from '@/features/canvas/utils/screenBox';
import { LABEL_FONT } from '@/features/canvas/utils/textWidth';
import { COMPOSTER_NAME_FONT_PX, COMPOSTER_NAME_HEIGHT_PX } from '@/features/composters/utils/composterNamePlaces';
import { canvasPalette } from '@/shared/theme/canvasPalette';

// What a name keeps clear of each side of the canvas.
const SIDE_ROOM_PX = 8;

type Props = {
  name: string;
  /** Where composterNamePlaces puts the name. */
  box: ScreenBox;
  /** The composter's own place: the name is drawn inside its group, so it follows a drag. */
  origin: PointCm;
  camera: CanvasCamera;
  canvasWidthPx: number;
  dark: boolean;
};

/** A composter's name, level with the screen. A long name, and one at a side of the canvas, is cut to the room it has. */
export function ComposterName({ name, box, origin, camera, canvasWidthPx, dark }: Props) {
  const colors = canvasPalette(dark);
  const shown = shownBox(box, camera, canvasWidthPx);
  if (!shown) return null;
  const start = planPoint({ xPx: shown.leftPx, yPx: shown.topPx }, camera);
  return (
    <Group
      x={start.xCm - origin.xCm}
      y={start.yCm - origin.yCm}
      rotation={-camera.rotationDeg}
      scaleX={1 / camera.pixelsPerCm}
      scaleY={1 / camera.pixelsPerCm}
      listening={false}
    >
      <Text
        text={name}
        width={shown.widthPx}
        height={COMPOSTER_NAME_HEIGHT_PX}
        fontSize={COMPOSTER_NAME_FONT_PX}
        fontFamily={LABEL_FONT}
        fill={colors.name}
        stroke={colors.nameOutline}
        strokeWidth={2}
        fillAfterStrokeEnabled
        align="center"
        verticalAlign="middle"
        wrap="none"
        ellipsis
      />
    </Group>
  );
}

// The part of the box the canvas has room for, taken evenly from both ends so the name stays in the middle of it.
function shownBox(box: ScreenBox, camera: CanvasCamera, canvasWidthPx: number): ScreenBox | null {
  const leftPx = camera.xPx + box.leftPx;
  const overPx = Math.max(SIDE_ROOM_PX - leftPx, leftPx + box.widthPx - (canvasWidthPx - SIDE_ROOM_PX), 0);
  const widthPx = box.widthPx - 2 * overPx;
  return widthPx > 0 ? { ...box, leftPx: box.leftPx + overPx, widthPx } : null;
}
