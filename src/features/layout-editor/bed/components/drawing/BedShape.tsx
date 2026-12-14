import type Konva from 'konva';
import { useLayoutEffect, useRef, useState } from 'react';
import { Group, Rect } from 'react-konva';

import type { Bed } from '@/domain/layout/bed';
import { getBedMovePosition } from '@/domain/layout/bedMovement';
import type { BedPosition } from '@/domain/layout/bedMovement';
import type { BedRoom } from '@/features/layout-editor/bed/types/bedDrawing';
import { BedPlantingMarks } from '@/features/layout-editor/planting/components/BedPlantingMarks';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type Props = {
  bed: Bed;
  room: BedRoom;
  look: { pixelsPerCm: number; dark: boolean; selected: boolean };
  access: { readOnly?: boolean; allowReadOnlyOpen?: boolean };
  handlers: {
    onSelect: (activate: boolean) => void;
    onOpen?: () => void;
    onMove: (bedId: string, position: BedPosition) => void;
    onMovingChange: (moving: boolean) => void;
    onMovePreview: (bed: Bed) => void;
  };
};

export function BedShape({ bed, room, look, access, handlers }: Props) {
  const { garden, beds } = room;
  const { pixelsPerCm, dark, selected } = look;
  const { readOnly = false, allowReadOnlyOpen = false } = access;
  const { onSelect, onOpen, onMove, onMovingChange, onMovePreview } = handlers;
  const colors = canvasPalette(dark);
  const groupRef = useRef<Konva.Group>(null);
  const lastValidPosition = useRef<BedPosition>({ xCm: bed.xCm, yCm: bed.yCm });
  const [isDragging, setIsDragging] = useState(false);

  useLayoutEffect(() => {
    // Reconcile with model state even when a rejected drop keeps the same coordinates.
    groupRef.current?.position({ x: bed.xCm, y: bed.yCm });
  }, [bed]);

  function constrainDrag(node: Konva.Node) {
    // Node coordinates are relative to the scaled layer, so they are already cm.
    const position =
      getBedMovePosition(bed, { xCm: node.x(), yCm: node.y() }, garden, beds) ?? lastValidPosition.current;
    lastValidPosition.current = position;
    // Update the node too: unchanged React props alone will not undo an invalid drag.
    node.position({ x: position.xCm, y: position.yCm });
    onMovePreview({ ...bed, ...position });
    return position;
  }

  return (
    <Group
      ref={groupRef}
      x={bed.xCm}
      y={bed.yCm}
      clipWidth={bed.widthCm}
      clipHeight={bed.lengthCm}
      draggable={!readOnly}
      onClick={() => onSelect(true)}
      onTap={() => onSelect(true)}
      onDblClick={() => {
        if (!readOnly || allowReadOnlyOpen) onOpen?.();
      }}
      onDragStart={() => {
        lastValidPosition.current = { xCm: bed.xCm, yCm: bed.yCm };
        setIsDragging(true);
        onSelect(false);
        onMovingChange(true);
      }}
      onDragMove={(event) => constrainDrag(event.target)}
      onDragEnd={(event) => {
        const position = constrainDrag(event.target);
        onMove(bed.id, position);
        setIsDragging(false);
        onMovingChange(false);
      }}
    >
      <Rect
        width={bed.widthCm}
        height={bed.lengthCm}
        fill={colors.bed}
        stroke={isDragging || selected ? colors.selected : colors.bedBorder}
        strokeWidth={isDragging || selected ? 3 : 1.5}
        strokeScaleEnabled={false}
      />
      <BedPlantingMarks dark={dark} bed={bed} pixelsPerCm={pixelsPerCm} />
    </Group>
  );
}
