import { useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type {
  BedAids,
  BedEdits,
  BedObstacles,
  BedOverlays,
  BedScene,
  BedSelection,
} from '@/features/layout-editor/bed/types/bedDrawing';
import { useChanged } from '@/shared/hooks/useChanged';

import { BedAlignmentGuides } from './BedAlignmentGuides';
import { BedDistanceGuides } from './BedDistanceGuides';
import { BedLabel } from './BedLabel';
import { BedResizeHandles } from './BedResizeHandles';
import { BedShape } from './BedShape';

type Props = {
  beds: readonly Bed[];
  scene: BedScene;
  selection: BedSelection;
  edits: BedEdits;
  obstacles?: BedObstacles;
  overlays?: BedOverlays;
  aids?: BedAids;
};

export function BedDrawing({ beds, scene, selection, edits, obstacles = {}, overlays = {}, aids = {} }: Props) {
  const { garden, pixelsPerCm, dark, viewRotationDeg } = scene;
  const { selectedId: selectedBedId, onSelect: onSelectBed, onOpen: onOpenBed, onPreview: onPreviewBed } = selection;
  const { allowReadOnlyOpen = false } = selection;
  const { onMove: onMoveBed, onResize: onResizeBed, canResize, resizePreview, onResizeBlocked } = edits;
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

  const resized = preview && resizePreview?.(preview);
  const shownBeds = beds.map(
    (bed) =>
      resized?.find((area) => area.id === bed.id) ??
      (preview?.id === bed.id && selectedBedId === bed.id ? preview : bed),
  );
  const selectedBed = shownBeds.find((bed) => bed.id === selectedBedId);
  // Keep movement previews separate so guide updates do not reset the dragged node.
  const guideBed = movePreview?.id === selectedBedId ? movePreview : selectedBed;

  return (
    <>
      {guideBed && !readOnly && (
        <BedAlignmentGuides bed={guideBed} beds={beds} garden={garden} pixelsPerCm={pixelsPerCm} dark={dark} />
      )}
      {shownBeds.map((bed) => (
        <BedShape
          key={bed.id}
          bed={bed}
          room={{ garden, beds: moveObstacles }}
          look={{ pixelsPerCm, dark, selected: bed.id === selectedBedId }}
          access={{ readOnly: readOnly || (!!editableBedId && editableBedId !== bed.id), allowReadOnlyOpen }}
          handlers={{
            onOpen: readOnly && !allowReadOnlyOpen ? undefined : () => onOpenBed?.(bed.id),
            onSelect: (activate) => onSelectBed(bed.id, activate),
            onMovingChange: (moving) => {
              setMovingId(moving ? bed.id : null);
              if (!moving) {
                setMovePreview(null);
                onPreviewBed?.(null);
              }
            },
            onMovePreview: (next) => {
              setMovePreview(next);
              onPreviewBed?.(next);
            },
            onMove: onMoveBed,
          }}
        />
      ))}
      {overlays.surface}
      {guideBed && showDistanceGuides && (
        <BedDistanceGuides
          bed={guideBed}
          beds={beds}
          garden={garden}
          pixelsPerCm={pixelsPerCm}
          dark={dark}
          viewRotationDeg={viewRotationDeg}
        />
      )}
      {showLabels &&
        shownBeds.map((bed) => (
          <BedLabel
            key={bed.id}
            bed={movePreview?.id === bed.id ? movePreview : bed}
            pixelsPerCm={pixelsPerCm}
            dark={dark}
            showSize={bed.id === selectedBedId}
          />
        ))}
      {overlays.content}
      {selectedBed &&
        resizeEnabled &&
        !movingId &&
        !readOnly &&
        (!editableBedId || editableBedId === selectedBed.id) && (
          <BedResizeHandles
            key={selectedBed.id}
            bed={selectedBed}
            room={{ garden, beds: resizeObstacles }}
            look={{ pixelsPerCm, dark }}
            handlers={{
              canResize,
              onBlocked: onResizeBlocked,
              onPreview: (next) => {
                setPreview(next);
                onPreviewBed?.(next);
              },
              onCommit: (resized) => {
                onResizeBed(resized.id, resized);
                setPreview(null);
                onPreviewBed?.(null);
              },
            }}
          />
        )}
    </>
  );
}
