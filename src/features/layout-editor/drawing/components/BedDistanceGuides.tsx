import { Group, Label, Line, Tag, Text } from 'react-konva';

import type { Bed, LayoutFootprint } from '@/domain/layout/bed';
import { bedClearances } from '@/domain/layout/bedClearances';
import type { SizeCm } from '@/domain/layout/garden';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { canvasPalette } from '@/shared/theme/canvasPalette';
import { formatLength } from '@/shared/units/length';

type BedDistanceGuidesProps = {
  bed: Bed;
  /** What stands around the bed: the other beds and the composters. */
  neighbours: readonly LayoutFootprint[];
  garden: SizeCm;
  pixelsPerCm: number;
  dark: boolean;
  cameraRotationDeg: 0 | 90;
};

export function BedDistanceGuides({
  bed,
  neighbours,
  garden,
  pixelsPerCm,
  dark,
  cameraRotationDeg,
}: BedDistanceGuidesProps) {
  const { locale } = useI18n();
  const tickCm = 4 / pixelsPerCm;
  const labelHeightCm = 20 / pixelsPerCm;
  const turned = cameraRotationDeg === 90;
  const colors = canvasPalette(dark);

  return (
    <Group listening={false}>
      {bedClearances(bed, garden, neighbours).map(({ side, kind, distanceCm, start, end }) => {
        const horizontal = side === 'left' || side === 'right';
        const color = kind === 'border' ? colors.borderGuide : colors.neighbourGuide;
        const text = formatLength(distanceCm, locale);
        const labelWidthCm = Math.min(turned ? garden.lengthCm : garden.widthCm, (text.length * 7 + 12) / pixelsPerCm);
        // Counter-turn the text while keeping its world-space bounds inside the garden.
        const boxWidthCm = turned ? labelHeightCm : labelWidthCm;
        const boxHeightCm = turned ? labelWidthCm : labelHeightCm;
        const labelX = (start.xCm + end.xCm) / 2 + (horizontal ? -boxWidthCm / 2 : tickCm * 2);
        const labelY = (start.yCm + end.yCm) / 2 - (horizontal ? boxHeightCm + tickCm : boxHeightCm / 2);
        const xCm = Math.max(0, Math.min(garden.widthCm - boxWidthCm, labelX));
        const yCm = Math.max(0, Math.min(garden.lengthCm - boxHeightCm, labelY));

        return (
          <Group key={side}>
            <Line points={[start.xCm, start.yCm, end.xCm, end.yCm]} stroke={color} strokeWidth={1.25 / pixelsPerCm} />
            {[
              { key: 'start', point: start },
              { key: 'end', point: end },
            ].map(({ key, point }) => (
              <Line
                key={key}
                stroke={color}
                strokeWidth={1.25 / pixelsPerCm}
                points={
                  horizontal
                    ? [point.xCm, point.yCm - tickCm, point.xCm, point.yCm + tickCm]
                    : [point.xCm - tickCm, point.yCm, point.xCm + tickCm, point.yCm]
                }
              />
            ))}
            <Label x={xCm} y={yCm + (turned ? labelWidthCm : 0)} rotation={-cameraRotationDeg}>
              <Tag fill={colors.label} stroke={color} strokeWidth={0.75 / pixelsPerCm} cornerRadius={3 / pixelsPerCm} />
              <Text
                text={text}
                width={labelWidthCm}
                height={labelHeightCm}
                padding={4 / pixelsPerCm}
                fontFamily="system-ui, sans-serif"
                fontSize={11 / pixelsPerCm}
                fill={color}
                align="center"
                verticalAlign="middle"
                wrap="none"
                ellipsis
              />
            </Label>
          </Group>
        );
      })}
    </Group>
  );
}
