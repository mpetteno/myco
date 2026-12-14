import { Shape } from 'react-konva';

import type { PlantRowGuide } from '@/domain/layout/plantingGeometry';
import type { PlantPoint } from '@/domain/layout/plantingPlan';
import { mixedCropColor } from '@/features/layout-editor/planting/utils/patternColors';
import { canvasPalette } from '@/shared/theme/canvasPalette';

export const areaColor = (index: number, dark = false): string => {
  const colors = canvasPalette(dark).plants;
  return colors[index % colors.length];
};

export function plantColor(key: string, dark = false): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return areaColor(hash, dark);
}

export function PlantingMarks({
  points,
  pixelsPerCm,
  showRows = false,
  rowGuides,
  dark,
  selection,
}: {
  dark: boolean;
  points: readonly PlantPoint[];
  pixelsPerCm: number;
  showRows?: boolean;
  rowGuides?: readonly PlantRowGuide[];
  selection?: { areaIndex: number; positions: ReadonlySet<string> };
}) {
  return (
    <Shape
      listening={false}
      sceneFunc={(context) => {
        const radiusCm = 2.5 / pixelsPerCm;
        if (showRows) {
          const rows = new Map<string, { first: PlantPoint; last: PlantPoint }>();
          for (const point of points) {
            const key = `${point.areaIndex}:${point.rowIndex}:${point.componentId ?? ''}`;
            const row = rows.get(key);
            if (row) row.last = point;
            else rows.set(key, { first: point, last: point });
          }
          context.lineWidth = 1 / pixelsPerCm;
          context.setLineDash([3 / pixelsPerCm, 3 / pixelsPerCm]);
          const guides: readonly PlantRowGuide[] =
            rowGuides ??
            [...rows.values()].map(({ first, last }) => ({
              areaIndex: first.areaIndex,
              x1Cm: first.xCm,
              y1Cm: first.yCm,
              x2Cm: last.xCm,
              y2Cm: last.yCm,
            }));
          for (const guide of guides) {
            context.beginPath();
            context.moveTo(guide.x1Cm, guide.y1Cm);
            context.lineTo(guide.x2Cm, guide.y2Cm);
            context.strokeStyle = guide.warning
              ? canvasPalette(dark).warning
              : guide.cropColorIndex !== undefined
                ? mixedCropColor(guide.cropColorIndex, dark)
                : guide.colorKey
                  ? plantColor(guide.colorKey, dark)
                  : areaColor(guide.areaIndex, dark);
            context.stroke();
          }
          context.setLineDash([]);
        }
        const groups = new Map<string, PlantPoint[]>();
        for (const point of points) {
          const color =
            point.cropColorIndex !== undefined
              ? mixedCropColor(point.cropColorIndex, dark)
              : point.colorKey
                ? plantColor(point.colorKey, dark)
                : areaColor(point.areaIndex, dark);
          const group = groups.get(color) ?? [];
          group.push(point);
          groups.set(color, group);
        }
        for (const [key, group] of groups) {
          context.beginPath();
          for (const point of group) {
            context.moveTo(point.xCm + radiusCm, point.yCm);
            context.arc(point.xCm, point.yCm, radiusCm, 0, Math.PI * 2);
          }
          context.fillStyle = key;
          context.fill();
        }
        if (selection?.positions.size) {
          const radius = 7 / pixelsPerCm;
          context.beginPath();
          for (const point of points) {
            if (
              point.areaIndex !== selection.areaIndex ||
              !point.positionId ||
              !selection.positions.has(point.positionId)
            )
              continue;
            context.moveTo(point.xCm + radius, point.yCm);
            context.arc(point.xCm, point.yCm, radius, 0, Math.PI * 2);
          }
          context.strokeStyle = canvasPalette(dark).chosenPlantHalo;
          context.lineWidth = 5 / pixelsPerCm;
          context.stroke();
          context.strokeStyle = canvasPalette(dark).chosenPlant;
          context.lineWidth = 2.5 / pixelsPerCm;
          context.stroke();
        }
      }}
    />
  );
}
