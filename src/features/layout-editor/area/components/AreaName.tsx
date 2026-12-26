import { Group, Rect, Text } from 'react-konva';

import { planPoint } from '@/features/canvas/utils/screenBox';
import type { ScreenBox, ScreenView } from '@/features/canvas/utils/screenBox';
import { LABEL_FONT } from '@/features/canvas/utils/textWidth';
import type { FittedName } from '@/features/layout-editor/area/utils/fittedAreaName';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type Props = { name: FittedName; room: ScreenBox; view: ScreenView; dark: boolean };

/** One area's name on a nearly solid label, in the middle of the room it has. */
export function AreaName({ name, room, view, dark }: Props) {
  const colors = canvasPalette(dark);
  const { widthPx, heightPx, lines, lineHeightPx } = name;
  const middle = planPoint({ xPx: room.leftPx + room.widthPx / 2, yPx: room.topPx + room.heightPx / 2 }, view);
  // Drawn in pixels about the middle of the area, level with the screen or a quarter turn from it.
  return (
    <Group
      x={middle.xCm}
      y={middle.yCm}
      rotation={-view.rotationDeg - (name.upright ? 90 : 0)}
      scaleX={1 / view.pixelsPerCm}
      scaleY={1 / view.pixelsPerCm}
    >
      <Rect
        x={-widthPx / 2}
        y={-heightPx / 2}
        width={widthPx}
        height={heightPx}
        cornerRadius={3}
        fill={colors.label}
        opacity={0.88}
      />
      {lines.map(({ text, fontSizePx, cultivar }, index) => (
        <Text
          key={cultivar ? 'cultivar' : text}
          text={text}
          x={-widthPx / 2}
          y={(index - lines.length / 2) * lineHeightPx}
          width={widthPx}
          height={lineHeightPx}
          fontSize={fontSizePx}
          fontFamily={LABEL_FONT}
          fill={colors.labelText}
          opacity={cultivar ? 0.8 : 1}
          align="center"
          verticalAlign="middle"
          wrap="none"
        />
      ))}
    </Group>
  );
}
