import { Group, Rect, Text } from 'react-konva';

import { planPoint } from '@/features/canvas/utils/screenBox';
import type { ScreenBox, ScreenView } from '@/features/canvas/utils/screenBox';
import { LABEL_FONT } from '@/features/canvas/utils/textWidth';
import type { FittedName } from '@/features/layout-editor/area/utils/fittedAreaName';
import { canvasPalette } from '@/shared/theme/canvasPalette';
import { keyedByText } from '@/shared/ui/listKeys';

type Props = {
  name: FittedName;
  room: ScreenBox;
  view: ScreenView;
  dark: boolean;
  /** Whether the area is the chosen one, whose label has the colours the other way round. */
  selected?: boolean;
};

// How far around a label a tap still counts, over both sides of it together.
const TAP_ROOM_PX = 8;

/** One area's name on a nearly solid label, in the middle of the room it has. */
export function AreaName({ name, room, view, dark, selected = false }: Props) {
  const colors = canvasPalette(dark);
  const [fill, textFill] = selected ? [colors.labelText, colors.label] : [colors.label, colors.labelText];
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
        fill={fill}
        opacity={selected ? 1 : 0.88}
        hitStrokeWidth={TAP_ROOM_PX}
      />
      {keyedByText(lines, ({ text }) => text).map(({ key, item: { text, fontSizePx, cultivar } }, index) => (
        <Text
          key={key}
          text={text}
          x={-widthPx / 2}
          y={(index - lines.length / 2) * lineHeightPx}
          width={widthPx}
          height={lineHeightPx}
          fontSize={fontSizePx}
          fontFamily={LABEL_FONT}
          fill={textFill}
          opacity={cultivar ? 0.8 : 1}
          align="center"
          verticalAlign="middle"
          wrap="none"
        />
      ))}
    </Group>
  );
}
