import { Group, Rect, Text } from 'react-konva';

import { LABEL_FONT } from '@/features/canvas/utils/textWidth';
import {
  bedLabelWidths,
  BED_NAME_FONT_PX,
  BED_SIZE_FONT_PX,
} from '@/features/layout-editor/drawing/utils/bedLabelWidths';
import { BED_NAME_HEIGHT_PX } from '@/features/layout-editor/drawing/utils/bedNamePlaces';
import type { BedNamePlace } from '@/features/layout-editor/drawing/utils/bedNamePlaces';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type BedLabelProps = {
  name: string;
  /** The bed's size, written after the name; empty for a bed that is not chosen. */
  size: string;
  place: BedNamePlace;
  pixelsPerCm: number;
  dark: boolean;
};

/**
 * A bed's name where bedNamePlaces puts it. A long name is cut to the room it has; the whole of
 * it stays in the drawing's description and in the chosen bed's toolbar.
 */
export function BedLabel({ name, size, place, pixelsPerCm, dark }: BedLabelProps) {
  const colors = canvasPalette(dark);
  const { sizePx, gapPx, namePx } = bedLabelWidths(name, size);
  const nameWidthPx = Math.min(namePx, place.widthPx - gapPx - sizePx);
  return (
    <Group
      x={place.start.xCm}
      y={place.start.yCm}
      rotation={place.rotationDeg}
      scaleX={1 / pixelsPerCm}
      scaleY={1 / pixelsPerCm}
      listening={false}
    >
      <Text
        text={name}
        width={nameWidthPx}
        height={BED_NAME_HEIGHT_PX}
        fontSize={BED_NAME_FONT_PX}
        fontFamily={LABEL_FONT}
        fill={colors.name}
        stroke={colors.nameOutline}
        strokeWidth={2}
        fillAfterStrokeEnabled
        verticalAlign="middle"
        wrap="none"
        ellipsis
      />
      {size && (
        <>
          <Rect
            x={nameWidthPx + gapPx}
            width={sizePx}
            height={BED_NAME_HEIGHT_PX}
            fill={colors.label}
            stroke={colors.bedBorder}
            strokeWidth={0.75}
            cornerRadius={4}
          />
          <Text
            x={nameWidthPx + gapPx}
            text={size}
            width={sizePx}
            height={BED_NAME_HEIGHT_PX}
            fontSize={BED_SIZE_FONT_PX}
            fontFamily={LABEL_FONT}
            fill={colors.labelText}
            align="center"
            verticalAlign="middle"
            wrap="none"
          />
        </>
      )}
    </Group>
  );
}
