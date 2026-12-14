import { Group, Line, Text } from 'react-konva';

import type { GardenDimensions } from '@/domain/layout/garden';
import type { PlanCamera } from '@/features/layout-editor/camera/utils/planCamera';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type Props = {
  dimensions: GardenDimensions;
  view: PlanCamera;
  dark: boolean;
};

export function GardenDimensionGuides({ dimensions, view, dark }: Props) {
  const { locale } = useI18n();
  const format = new Intl.NumberFormat(locale, { style: 'unit', unit: 'centimeter' });
  const colors = canvasPalette(dark);
  const { pixelsPerCm, rotationDeg } = view;
  const turned = rotationDeg === 90;
  const horizontalCm = turned ? dimensions.lengthCm : dimensions.widthCm;
  const verticalCm = turned ? dimensions.widthCm : dimensions.lengthCm;
  const gap = 9;
  const guides = [
    { cm: horizontalCm, x: 0, y: -gap, rotation: 0 },
    { cm: verticalCm, x: -gap, y: verticalCm * pixelsPerCm, rotation: -90 },
  ];

  // Anchor at the visible top-left corner and draw in pixels to keep labels legible at any zoom.
  return (
    <Group
      y={turned ? dimensions.lengthCm : 0}
      rotation={-rotationDeg}
      scaleX={1 / pixelsPerCm}
      scaleY={1 / pixelsPerCm}
      listening={false}
    >
      {guides.map(({ cm, x, y, rotation }) => {
        const span = cm * pixelsPerCm;
        const labelWidth = Math.max(span, 100);
        return (
          <Group key={rotation} x={x} y={y} rotation={rotation}>
            <Line
              points={[0, 3, 0, -3, 0, 0, span, 0, span, -3, span, 3]}
              stroke={colors.gardenBorder}
              strokeWidth={1}
            />
            <Text
              text={format.format(cm)}
              x={(span - labelWidth) / 2}
              y={-8}
              width={labelWidth}
              height={16}
              fontFamily="system-ui, sans-serif"
              fontSize={11}
              align="center"
              verticalAlign="middle"
              wrap="none"
              fill={colors.labelText}
              stroke={colors.label}
              strokeWidth={4}
              fillAfterStrokeEnabled
            />
          </Group>
        );
      })}
    </Group>
  );
}
