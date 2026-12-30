import { useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type {
  BedAids,
  BedEdits,
  BedObstacles,
  BedOverlays,
  BedDrawingContext,
  BedSelection,
} from '@/features/layout-editor/drawing/types/bedDrawing';
import { bedLabelWidths } from '@/features/layout-editor/drawing/utils/bedLabelWidths';
import { bedNamePlaces } from '@/features/layout-editor/drawing/utils/bedNamePlaces';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatSize } from '@/shared/units/length';

import { BedAlignmentGuides } from './BedAlignmentGuides';
import { BedDistanceGuides } from './BedDistanceGuides';
import { BedLabel } from './BedLabel';
import { BedResizeHandles } from './BedResizeHandles';
import { BedShape } from './BedShape';

type Props = {
  beds: readonly Bed[];
  context: BedDrawingContext;
  selection: BedSelection;
  edits: BedEdits;
  obstacles?: BedObstacles;
  overlays?: BedOverlays;
  aids?: BedAids;
};

export function BedDrawing({ beds, context, selection, edits, obstacles = {}, overlays = {}, aids = {} }: Props) {
  const { locale } = useI18n();
  const { garden, pixelsPerCm, dark, cameraRotationDeg } = context;
  const { selectedId: selectedBedId, onSelect: onSelectBed, onSelectAlso } = selection;
  const { onOpen: onOpenBed, onPreview: onPreviewBed } = selection;
  const { allowReadOnlyOpen = false, chosenIds } = selection;
  const { onMove: onMoveBed, onResize: onResizeBed, canResize, onResizeBlocked } = edits;
  const { readOnly = false, editableBedId, resizeEnabled = true } = edits;
  const { showLabels = true, showDistanceGuides = true } = aids;
  const moveObstacles = obstacles.move ?? beds;
  const resizeObstacles = obstacles.resize ?? moveObstacles;
  const [preview, setPreview] = useState<Bed | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [movePreview, setMovePreview] = useState<Bed | null>(null);

  const bedsChanged = useChanged([beds]);
  const selectionChanged = useChanged([selectedBedId]);
  if (bedsChanged) {
    setPreview(null);
    setMovePreview(null);
  }
  if (selectionChanged) {
    setPreview((current) => (current?.id === selectedBedId ? current : null));
    setMovePreview((current) => (current?.id === selectedBedId ? current : null));
  }

  // The parent's resized beds follow the same preview, which this drawing keeps for its handles.
  const resized = preview && edits.resized;
  const shownBeds = beds.map(
    (bed) =>
      resized?.find((area) => area.id === bed.id) ??
      (preview?.id === bed.id && selectedBedId === bed.id ? preview : bed),
  );
  const selectedBed = shownBeds.find((bed) => bed.id === selectedBedId);
  // Keep movement previews separate so guide updates do not reset the dragged node.
  const guideBed = movePreview?.id === selectedBedId ? movePreview : selectedBed;

  // Every name's place follows the bed being moved, so none is drawn under it.
  const labels = showLabels
    ? shownBeds.map((bed) => {
        const size = bed.id === selectedBedId ? formatSize(bed, locale) : '';
        return { bed: movePreview?.id === bed.id ? movePreview : bed, size, ...bedLabelWidths(bed.name, size) };
      })
    : [];
  const standing = [
    ...labels.map(({ bed }) => bed),
    ...moveObstacles.filter((item) => !beds.some((bed) => bed.id === item.id)),
    ...(obstacles.names ?? []),
  ];
  const namePlaces = bedNamePlaces(labels, standing, garden, { pixelsPerCm, rotationDeg: cameraRotationDeg });

  const moveRoom = { garden, beds: moveObstacles };
  const resizeRoom = { garden, beds: resizeObstacles };
  const handleLook = { pixelsPerCm, dark };
  // What a bed's shape reports: choosing, opening and moving it, and the move it previews.
  const shapeHandlers = (bed: Bed) => ({
    onOpen: readOnly && !allowReadOnlyOpen ? undefined : () => onOpenBed?.(bed.id),
    onSelect: (openDetails: boolean) => onSelectBed(bed.id, openDetails),
    onSelectAlso: onSelectAlso && (() => onSelectAlso(bed.id)),
    onMovingChange: (moving: boolean) => {
      setMovingId(moving ? bed.id : null);
      if (!moving) {
        setMovePreview(null);
        onPreviewBed?.(null);
      }
    },
    onMovePreview: (next: Bed) => {
      setMovePreview(next);
      onPreviewBed?.(next);
    },
    onMove: onMoveBed,
  });
  const resizeHandlers = {
    canResize,
    onBlocked: onResizeBlocked,
    onPreview: (next: Bed) => {
      setPreview(next);
      onPreviewBed?.(next);
    },
    onCommit: (next: Bed) => {
      onResizeBed(next.id, next);
      setPreview(null);
      onPreviewBed?.(null);
    },
  };

  return (
    <>
      {guideBed && !readOnly && (
        <BedAlignmentGuides bed={guideBed} beds={beds} garden={garden} pixelsPerCm={pixelsPerCm} dark={dark} />
      )}
      {shownBeds.map((bed) => {
        const nameInside = namePlaces.get(bed.id)?.inside;
        const selected = bed.id === selectedBedId || !!chosenIds?.includes(bed.id);
        const look = { pixelsPerCm, dark, cameraRotationDeg, selected, nameInside };
        const access = { readOnly: readOnly || (!!editableBedId && editableBedId !== bed.id), allowReadOnlyOpen };
        return (
          <BedShape key={bed.id} bed={bed} room={moveRoom} look={look} access={access} handlers={shapeHandlers(bed)} />
        );
      })}
      {overlays.surface}
      {labels.map(({ bed, size }) => {
        const place = namePlaces.get(bed.id);
        return (
          place && (
            <BedLabel key={bed.id} name={bed.name} size={size} place={place} pixelsPerCm={pixelsPerCm} dark={dark} />
          )
        );
      })}
      {guideBed && showDistanceGuides && (
        <BedDistanceGuides
          bed={guideBed}
          neighbours={moveObstacles}
          garden={garden}
          pixelsPerCm={pixelsPerCm}
          dark={dark}
          cameraRotationDeg={cameraRotationDeg}
        />
      )}
      {overlays.content}
      {selectedBed &&
        resizeEnabled &&
        !movingId &&
        !readOnly &&
        (!editableBedId || editableBedId === selectedBed.id) && (
          <BedResizeHandles
            key={selectedBed.id}
            bed={selectedBed}
            room={resizeRoom}
            look={handleLook}
            handlers={resizeHandlers}
          />
        )}
    </>
  );
}
