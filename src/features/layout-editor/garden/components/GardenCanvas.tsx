import type Konva from 'konva';
import { useRef } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { composterBounds } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import type { SizeCm } from '@/domain/layout/garden';
import { useCanvasCamera } from '@/features/canvas/hooks/useCanvasCamera';
import type { CameraInput } from '@/features/canvas/hooks/useCanvasCamera';
import type { CanvasCamera } from '@/features/canvas/utils/canvasCamera';
import { boundsWithFootprints } from '@/features/canvas/utils/fittedCamera';
import { ComposterDrawing } from '@/features/composters/components/ComposterDrawing';
import type { ComposterCanvas } from '@/features/composters/components/ComposterDrawing';
import { composterNames } from '@/features/composters/utils/composterNames';
import { BedDrawing } from '@/features/layout-editor/drawing/components/BedDrawing';
import { SelectionStatus } from '@/features/layout-editor/drawing/components/SelectionStatus';
import type {
  BedDrawingContext,
  BedEdits,
  BedObstacles,
  BedSelection,
} from '@/features/layout-editor/drawing/types/bedDrawing';
import { useGardenEditing } from '@/features/layout-editor/garden/hooks/GardenEditingContext';
import { handleGardenKey } from '@/features/layout-editor/garden/utils/gardenCanvasKeyboard';
import type { SelectGardenObject } from '@/features/layout-editor/garden/utils/gardenCanvasKeyboard';
import { gardenCanvasDescription, gardenSelectionText } from '@/features/layout-editor/garden/utils/gardenCanvasText';
import {
  CropColorIndexContext,
  useGardenCropColors,
} from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { useElementSize } from '@/shared/hooks/useElementSize';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useDarkMode } from '@/shared/theme/useTheme';
import { useScopedId } from '@/shared/ui/FieldScope';

import { GardenCanvasStage } from './GardenCanvasStage';
import { GardenDimensionGuides } from './GardenDimensionGuides';

export const gardenCanvasId = 'garden-canvas';

const noComposters: Composter[] = [];

const noCamera: Partial<CameraInput> = {};

type GardenCanvasProps = {
  dimensions: SizeCm;
  beds: readonly Bed[];
  composters?: readonly Composter[];
  selectedId: string | null;
  onSelect: SelectGardenObject;
  /** The screen's camera handle, when it has camera controls, and whether a drag pans. */
  camera?: Partial<CameraInput>;
};

/**
 * The garden drawn with its beds and composters, where one is selected. It is read-only unless
 * the screen places what may be changed around it (GardenEditingContext).
 */
export function GardenCanvas({
  dimensions,
  beds,
  composters = noComposters,
  selectedId,
  onSelect,
  camera: cameraInput = noCamera,
}: GardenCanvasProps) {
  const editing = useGardenEditing();
  const { handle, panning = false } = cameraInput;
  const { onMoveBed, onResizeBed, onResizeBlocked, onMoveComposter, onEditBed } = editing;
  const { readOnly = false, allowReadOnlyOpen = false } = editing;
  const { showDimensions = false, resizing = false, correctionBedId } = editing;
  const { t, locale } = useI18n();
  const cropColors = useGardenCropColors(beds);
  const { ref, sizePx } = useElementSize();
  const dark = useDarkMode();
  const stage = useRef<Konva.Stage>(null);
  const canvasId = useScopedId(gardenCanvasId);
  const composterFootprints = composters.map(composterBounds);
  const obstacles = [...beds, ...composterFootprints];
  const layoutBounds = composterFootprints.length ? boundsWithFootprints(dimensions, composterFootprints) : undefined;
  const { camera, gesturing, canInteract, canCommit } = useCanvasCamera(
    { element: ref, stage },
    { dimensions, targets: obstacles, size: sizePx, layoutBounds },
    { handle, panning },
  );
  const names = camera && composterNames(composters, camera, obstacles);
  const select = (id: string | null, openDetails = true) => {
    if (canInteract()) onSelect(id, { openDetails });
  };
  const selected = beds.find((bed) => bed.id === selectedId);
  const composter = composters.find((item) => item.id === selectedId);
  const locked = readOnly || panning || gesturing;
  const canMoveComposter = !!onMoveComposter && !correctionBedId && !locked;
  const composterText = composter ? t('composter.selected', { name: composter.name }) : '';
  const description = [
    gardenCanvasDescription({ t, locale }, { dimensions, beds, selected, readOnly, opensBeds: !!onEditBed }),
    composters.length ? t('composter.canvasCount', { count: composters.length }) : '',
    composterText,
  ];
  const canOpen = (bed: Bed) => (!readOnly || allowReadOnlyOpen) && (!correctionBedId || correctionBedId === bed.id);
  const bedSelection: BedSelection = {
    allowReadOnlyOpen,
    selectedId,
    onSelect: select,
    onOpen: (id) => {
      if (canInteract()) onEditBed?.(id);
    },
  };
  const bedEdits: BedEdits = {
    readOnly: locked,
    editableBedId: correctionBedId,
    resizeEnabled: resizing,
    onMove: (id, position) => {
      if (!readOnly && canCommit()) onMoveBed?.(id, position);
    },
    onResize: (id, bounds) => {
      if (!readOnly && canCommit()) onResizeBed?.(id, bounds);
    },
    onResizeBlocked,
  };
  const bedObstacles: BedObstacles = { move: obstacles, names: names?.footprints };

  return (
    <CropColorIndexContext value={cropColors}>
      <SelectionStatus selectedId={selectedId} text={gardenSelectionText({ t, locale }, selected, composterText)} />
      <div
        id={canvasId}
        ref={ref}
        data-editor-drawing
        role="region"
        tabIndex={0}
        aria-label={description.filter(Boolean).join(' ')}
        onKeyDown={(event) =>
          handleGardenKey(event, {
            obstacles,
            selectedId,
            composter,
            openable: selected && canOpen(selected) ? selected : undefined,
            onSelect,
            handlers: editing,
            movable: !locked && canCommit() ? selected : undefined,
            turned: camera?.rotationDeg === 90,
          })
        }
        className="h-full min-h-0 w-full overflow-hidden bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600 dark:bg-stone-950"
      >
        {camera && (
          <GardenCanvasStage
            stage={stage}
            size={sizePx}
            camera={camera}
            garden={dimensions}
            dark={dark}
            cursor={stageCursor(panning || !readOnly, gesturing)}
            onTapGround={() => select(null)}
          >
            <BedDrawing
              key={gesturing ? 'camera' : 'edit'}
              beds={beds}
              selection={bedSelection}
              context={bedContext(dimensions, camera, dark)}
              edits={bedEdits}
              obstacles={bedObstacles}
            />
            {composters.map((item) => (
              <ComposterDrawing
                key={`${item.id}:${gesturing}`}
                composter={item}
                occupied={obstacles}
                nameBox={names?.boxes.get(item.id)}
                canvas={composterCanvas(camera, dark, sizePx.widthPx)}
                selected={item.id === selectedId}
                movable={canMoveComposter}
                onSelect={(openDetails) => select(item.id, openDetails)}
                onMove={(position) => {
                  if (canMoveComposter && canCommit()) onMoveComposter?.(item.id, position);
                }}
              />
            ))}
            {showDimensions && <GardenDimensionGuides dimensions={dimensions} camera={camera} dark={dark} />}
          </GardenCanvasStage>
        )}
      </div>
    </CropColorIndexContext>
  );
}

// Where the beds are drawn, for the camera as it stands.
function bedContext(garden: SizeCm, camera: CanvasCamera, dark: boolean): BedDrawingContext {
  return { garden, pixelsPerCm: camera.pixelsPerCm, dark, cameraRotationDeg: camera.rotationDeg };
}

// The canvas a composter is drawn on, for the camera as it stands.
function composterCanvas(camera: CanvasCamera, dark: boolean, widthPx: number): ComposterCanvas {
  return { dark, camera, widthPx };
}

function stageCursor(grabbable: boolean, gesturing: boolean): string {
  if (!grabbable) return '';
  return gesturing ? 'cursor-grabbing' : 'cursor-grab active:cursor-grabbing';
}
