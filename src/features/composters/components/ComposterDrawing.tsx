import type Konva from 'konva';
import { useLayoutEffect, useRef } from 'react';
import { Circle, Group, Rect, Text } from 'react-konva';

import type { LayoutFootprint } from '@/domain/layout/bed';
import { composterBounds, composterMovePosition } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import type { PointCm } from '@/domain/layout/geometry';
import type { CanvasCamera } from '@/features/canvas/utils/canvasCamera';
import { canvasPalette } from '@/shared/theme/canvasPalette';

/** The canvas a composter is drawn on: its colours, camera and width on screen. */
export type ComposterCanvas = { dark: boolean; camera: CanvasCamera; widthPx: number };

type Props = {
  composter: Composter;
  canvas: ComposterCanvas;
  occupied: readonly LayoutFootprint[];
  selected: boolean;
  movable: boolean;
  onSelect: (openDetails: boolean) => void;
  onMove: (position: PointCm) => void;
};

export function ComposterDrawing({ composter, canvas, occupied, selected, movable, onSelect, onMove }: Props) {
  const { dark, camera, widthPx: canvasWidthPx } = canvas;
  const colors = canvasPalette(dark);
  const group = useRef<Konva.Group>(null);
  const lastValid = useRef<PointCm>(composter);
  const bounds = composterBounds(composter);
  const size = bounds.widthCm;
  const { pixelsPerCm, rotationDeg } = camera;
  const turned = rotationDeg === 90;
  const labelGap = 6 / pixelsPerCm;
  const labelCenterPx = camera.xPx + (turned ? -composter.yCm - size / 2 : composter.xCm + size / 2) * pixelsPerCm;
  const spaceOnEitherSidePx = Math.min(labelCenterPx, canvasWidthPx - labelCenterPx) - 8;
  const labelWidthCm = Math.min(200, 2 * spaceOnEitherSidePx) / pixelsPerCm;
  const style = {
    fill: colors.composter,
    stroke: selected ? colors.selected : colors.composterBorder,
    strokeWidth: selected ? 3 : 1.5,
    strokeScaleEnabled: false,
  };

  useLayoutEffect(() => {
    group.current?.position({ x: composter.xCm, y: composter.yCm });
  }, [composter, movable]);

  function constrain(node: Konva.Node) {
    const next = composterMovePosition(bounds, { xCm: node.x(), yCm: node.y() }, occupied) ?? lastValid.current;
    lastValid.current = next;
    node.position({ x: next.xCm, y: next.yCm });
    return next;
  }

  return (
    <Group
      ref={group}
      x={composter.xCm}
      y={composter.yCm}
      draggable={movable}
      onClick={() => onSelect(true)}
      onTap={() => onSelect(true)}
      onDragStart={() => {
        lastValid.current = composter;
        onSelect(false);
      }}
      onDragMove={(event) => constrain(event.target)}
      onDragEnd={(event) => {
        const position = constrain(event.target);
        if (movable) onMove(position);
      }}
    >
      {composter.shape === 'cube' ? (
        <Rect width={size} height={size} {...style} />
      ) : (
        <Circle x={composter.radiusCm} y={composter.radiusCm} radius={composter.radiusCm} {...style} />
      )}
      {labelWidthCm > 0 && (
        <Group
          x={turned ? size + labelGap : size / 2}
          y={turned ? size / 2 : size + labelGap}
          rotation={-rotationDeg}
          listening={false}
        >
          <Text
            text={composter.name}
            x={-labelWidthCm / 2}
            width={labelWidthCm}
            height={18 / pixelsPerCm}
            fontSize={13 / pixelsPerCm}
            fontFamily="system-ui, sans-serif"
            fill={colors.name}
            stroke={colors.nameOutline}
            strokeWidth={2 / pixelsPerCm}
            fillAfterStrokeEnabled
            align="center"
            verticalAlign="middle"
            wrap="none"
            ellipsis
          />
        </Group>
      )}
    </Group>
  );
}
