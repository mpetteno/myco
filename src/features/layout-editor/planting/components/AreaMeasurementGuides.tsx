import { Group, Label, Line, Tag, Text } from 'react-konva';

import { visibleAreaMeasurements } from '@/domain/layout/areaMeasurements';
import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import type { SizeCm } from '@/domain/layout/garden';
import type { PointCm } from '@/domain/layout/geometry';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { canvasPalette } from '@/shared/theme/canvasPalette';
import { formatLength } from '@/shared/units/length';

type AreaMeasurementGuidesProps = {
  measurements: readonly AreaMeasurement[];
  bedSize: SizeCm;
  pixelsPerCm: number;
  dark: boolean;
  cameraRotationDeg: 0 | 90;
};

export function AreaMeasurementGuides({
  measurements,
  bedSize,
  pixelsPerCm,
  dark,
  cameraRotationDeg,
}: AreaMeasurementGuidesProps) {
  const { locale } = useI18n();
  const tick = 3 / pixelsPerCm,
    textHeightCm = 18 / pixelsPerCm;
  const turned = cameraRotationDeg === 90;
  const colors = canvasPalette(dark);
  return (
    <Group listening={false}>
      {visibleAreaMeasurements(measurements).map((item) => {
        const { start, end, warning } = item;
        const horizontal = start.yCm === end.yCm;
        const color = warning ? colors.warning : colors.borderGuide;
        const text = `${formatLength(item.distanceCm, locale)}${warning ? ' !' : ''}`;
        const textWidthCm = (text.length * 6.5 + 10) / pixelsPerCm;
        const label = { widthCm: turned ? textHeightCm : textWidthCm, lengthCm: turned ? textWidthCm : textHeightCm };
        const { xCm, yCm } = labelPosition(item, { label, bedSize, gapCm: tick });
        return (
          <Group key={item.id}>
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
                    ? [point.xCm, point.yCm - tick, point.xCm, point.yCm + tick]
                    : [point.xCm - tick, point.yCm, point.xCm + tick, point.yCm]
                }
              />
            ))}
            <Label x={xCm} y={yCm + (turned ? textWidthCm : 0)} rotation={-cameraRotationDeg}>
              <Tag fill={colors.label} stroke={color} strokeWidth={0.75 / pixelsPerCm} cornerRadius={3 / pixelsPerCm} />
              <Text
                text={text}
                width={textWidthCm}
                height={textHeightCm}
                padding={3 / pixelsPerCm}
                fontSize={11 / pixelsPerCm}
                fontFamily="system-ui, sans-serif"
                fill={color}
                align="center"
                verticalAlign="middle"
                wrap="none"
              />
            </Label>
          </Group>
        );
      })}
    </Group>
  );
}

// Where a measurement's label goes: over the middle of a line across the bed, beside one along it, and inside the bed.
function labelPosition(
  { start, end }: AreaMeasurement,
  { label, bedSize, gapCm }: { label: SizeCm; bedSize: SizeCm; gapCm: number },
): PointCm {
  const horizontal = start.yCm === end.yCm;
  const middleXCm = (start.xCm + end.xCm) / 2;
  const middleYCm = (start.yCm + end.yCm) / 2;
  const xCm = horizontal ? middleXCm - label.widthCm / 2 : middleXCm + gapCm;
  const yCm = horizontal ? middleYCm - label.lengthCm - gapCm : middleYCm - label.lengthCm / 2;
  return {
    xCm: Math.max(0, Math.min(bedSize.widthCm - label.widthCm, xCm)),
    yCm: Math.max(0, Math.min(bedSize.lengthCm - label.lengthCm, yCm)),
  };
}
