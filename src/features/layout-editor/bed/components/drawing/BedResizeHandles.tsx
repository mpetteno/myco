import type Konva from 'konva';
import { useRef } from 'react';
import { Circle } from 'react-konva';

import type { Bed } from '@/domain/layout/bed';
import { getResizedBed, getResizeHandlePosition, RESIZE_HANDLES } from '@/domain/layout/bedResize';
import type { ResizeHandle } from '@/domain/layout/bedResize';
import type { BedRoom } from '@/features/layout-editor/bed/types/bedDrawing';
import type { Message } from '@/shared/i18n/i18n';
import { canvasPalette } from '@/shared/theme/canvasPalette';

type Props = {
  bed: Bed;
  room: BedRoom;
  look: { pixelsPerCm: number; dark?: boolean };
  handlers: {
    onPreview: (bed: Bed) => void;
    onCommit: (bed: Bed) => void;
    canResize?: (bed: Bed) => boolean;
    onBlocked?: (message: Message | null) => void;
  };
};

export function BedResizeHandles({ bed, room, look, handlers }: Props) {
  const { garden, beds } = room;
  const { pixelsPerCm, dark = false } = look;
  const { onPreview, onCommit, canResize, onBlocked } = handlers;
  const colors = canvasPalette(dark);
  const gesture = useRef({ original: bed, lastValid: bed });

  function resize(node: Konva.Node, handle: ResizeHandle, { reportBlocked = true }: { reportBlocked?: boolean } = {}) {
    const result = getResizedBed(gesture.current.original, handle, { xCm: node.x(), yCm: node.y() }, { garden, beds });
    if (result && reportBlocked) onBlocked?.('error' in result ? result.error : null);
    const proposed = result && 'bed' in result ? result.bed : null;
    const resized = proposed && (!canResize || canResize(proposed)) ? proposed : gesture.current.lastValid;
    gesture.current.lastValid = resized;
    const position = getResizeHandlePosition(resized, handle);
    node.position({ x: position.xCm, y: position.yCm });
    onPreview(resized);
    return resized;
  }

  return (
    <>
      {RESIZE_HANDLES.map((handle) => {
        const position = getResizeHandlePosition(bed, handle);
        return (
          <Circle
            key={handle}
            x={position.xCm}
            y={position.yCm}
            radius={5 / pixelsPerCm}
            fill={colors.handle}
            stroke={colors.bedBorder}
            strokeWidth={1.5 / pixelsPerCm}
            hitStrokeWidth={22 / pixelsPerCm}
            draggable
            onDragStart={() => {
              gesture.current = { original: bed, lastValid: bed };
              onPreview(bed);
            }}
            onDragMove={(event) => resize(event.target, handle)}
            // Rejected moves restore the handle to valid bounds. Keep their explanation on drop.
            onDragEnd={(event) => onCommit(resize(event.target, handle, { reportBlocked: false }))}
          />
        );
      })}
    </>
  );
}
