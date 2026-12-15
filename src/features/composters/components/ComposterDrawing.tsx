import type Konva from 'konva';
import { useLayoutEffect, useRef } from 'react';
import { Circle, Group, Rect, Text } from 'react-konva';

import type { LayoutFootprint } from '@/domain/layout/bed';
import type { BedPosition } from '@/domain/layout/bedMovement';
import { composterBounds, getComposterMovePosition } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import type { PlanCamera } from '@/features/layout-editor/camera/utils/planCamera';
import { canvasPalette } from '@/shared/theme/canvasPalette';

/** The canvas a composter is drawn on: its colours, camera and width on screen. */
export type ComposterCanvas = { dark: boolean; view: PlanCamera; widthPx: number };

type Props = {
  bin: Composter;
  canvas: ComposterCanvas;
  occupied: readonly LayoutFootprint[];
  selected: boolean;
  movable: boolean;
  onSelect: (activate: boolean) => void;
  onMove: (position: BedPosition) => void;
};

export function ComposterDrawing({ bin, canvas, occupied, selected, movable, onSelect, onMove }: Props) {
  const { dark, view, widthPx: canvasWidthPx } = canvas;
  const colors = canvasPalette(dark);
  const group = useRef<Konva.Group>(null);
  const lastValid = useRef<BedPosition>(bin);
  const bounds = composterBounds(bin);
  const size = bounds.widthCm;
  const { pixelsPerCm, rotationDeg } = view;
  const turned = rotationDeg === 90;
  const labelGap = 6 / pixelsPerCm;
  const labelCenterPx = view.xPx + (turned ? -bin.yCm - size / 2 : bin.xCm + size / 2) * pixelsPerCm;
  const spaceOnEitherSidePx = Math.min(labelCenterPx, canvasWidthPx - labelCenterPx) - 8;
  const labelWidthCm = Math.min(200, 2 * spaceOnEitherSidePx) / pixelsPerCm;
  const style = {
    fill: colors.composter,
    stroke: selected ? colors.selected : colors.composterBorder,
    strokeWidth: selected ? 3 : 1.5,
    strokeScaleEnabled: false,
  };

  useLayoutEffect(() => {
    group.current?.position({ x: bin.xCm, y: bin.yCm });
  }, [bin, movable]);

  function constrain(node: Konva.Node) {
    const next = getComposterMovePosition(bounds, { xCm: node.x(), yCm: node.y() }, occupied) ?? lastValid.current;
    lastValid.current = next;
    node.position({ x: next.xCm, y: next.yCm });
    return next;
  }

  return (
    <Group
      ref={group}
      x={bin.xCm}
      y={bin.yCm}
      draggable={movable}
      onClick={() => onSelect(true)}
      onTap={() => onSelect(true)}
      onDragStart={() => {
        lastValid.current = bin;
        onSelect(false);
      }}
      onDragMove={(event) => constrain(event.target)}
      onDragEnd={(event) => {
        const position = constrain(event.target);
        if (movable) onMove(position);
      }}
    >
      {bin.shape === 'cube' ? (
        <Rect width={size} height={size} {...style} />
      ) : (
        <Circle x={bin.radiusCm} y={bin.radiusCm} radius={bin.radiusCm} {...style} />
      )}
      {labelWidthCm > 0 && (
        <Group
          x={turned ? size + labelGap : size / 2}
          y={turned ? size / 2 : size + labelGap}
          rotation={-rotationDeg}
          listening={false}
        >
          <Text
            text={bin.name}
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
