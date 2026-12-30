import type Konva from 'konva';
import { useLayoutEffect, useRef } from 'react';
import { Circle, Group, Rect } from 'react-konva';

import type { LayoutFootprint } from '@/domain/layout/bed';
import { composterBounds, composterMovePosition } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import type { PointCm } from '@/domain/layout/geometry';
import type { CanvasCamera } from '@/features/canvas/utils/canvasCamera';
import type { ScreenBox } from '@/features/canvas/utils/screenBox';
import { canvasPalette } from '@/shared/theme/canvasPalette';

import { ComposterName } from './ComposterName';

/** The canvas a composter is drawn on: its colours, camera and width on screen. */
export type ComposterCanvas = { dark: boolean; camera: CanvasCamera; widthPx: number };

type Props = {
  composter: Composter;
  canvas: ComposterCanvas;
  occupied: readonly LayoutFootprint[];
  /** Where its name goes on the screen; without it the composter is drawn with no name. */
  nameBox?: ScreenBox;
  selected: boolean;
  movable: boolean;
  onSelect: (openDetails: boolean) => void;
  onMove: (position: PointCm) => void;
};

export function ComposterDrawing({ composter, canvas, occupied, nameBox, selected, movable, onSelect, onMove }: Props) {
  const { dark, camera, widthPx: canvasWidthPx } = canvas;
  const colors = canvasPalette(dark);
  const group = useRef<Konva.Group>(null);
  const lastValid = useRef<PointCm>(composter);
  const bounds = composterBounds(composter);
  const size = bounds.widthCm;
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
      {nameBox && (
        <ComposterName
          name={composter.name}
          box={nameBox}
          origin={composter}
          camera={camera}
          canvasWidthPx={canvasWidthPx}
          dark={dark}
        />
      )}
    </Group>
  );
}
