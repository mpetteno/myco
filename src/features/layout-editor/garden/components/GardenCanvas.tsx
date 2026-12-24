import type Konva from 'konva';
import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { Layer, Rect, Stage } from 'react-konva';

import type { Bed } from '@/domain/layout/bed';
import { composterBounds } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import type { SizeCm } from '@/domain/layout/garden';
import type { RectCm, PointCm } from '@/domain/layout/geometry';
import { useCanvasCamera } from '@/features/canvas/hooks/useCanvasCamera';
import type { CameraHandle } from '@/features/canvas/utils/cameraHandle';
import { boundsWithFootprints } from '@/features/canvas/utils/fittedCamera';
import { ComposterDrawing } from '@/features/composters/components/ComposterDrawing';
import { BedDrawing } from '@/features/layout-editor/drawing/components/BedDrawing';
import { GardenGrid } from '@/features/layout-editor/drawing/components/GardenGrid';
import { SelectionStatus } from '@/features/layout-editor/drawing/components/SelectionStatus';
import {
  CropColorIndexContext,
  useGardenCropColors,
} from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { useElementSize } from '@/shared/hooks/useElementSize';
import type { I18n, Message } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { canvasPalette } from '@/shared/theme/canvasPalette';
import { useDarkMode } from '@/shared/theme/useTheme';
import { useScopedId } from '@/shared/ui/FieldScope';
import { formatSides } from '@/shared/units/length';

import { GardenDimensionGuides } from './GardenDimensionGuides';

export const gardenCanvasId = 'garden-canvas';

const noComposters: Composter[] = [];

const noCamera = {};

const noMode = {};

const noHandlers = {};

type GardenCanvasProps = {
  dimensions: SizeCm;
  beds: readonly Bed[];
  composters?: readonly Composter[];
  selection: { selectedId: string | null; onSelect: SelectObject };
  /** The screen's camera handle, when it has camera controls, and whether a drag pans. */
  camera?: { handle?: CameraHandle; panning?: boolean };
  /** What the drawing reports; a read-only drawing that opens nothing needs none. */
  handlers?: {
    onMoveBed?: (bedId: string, position: PointCm) => void;
    onResizeBed?: (bedId: string, bounds: RectCm) => void;
    onResizeBlocked?: (message: Message | null) => void;
    onMoveComposter?: (id: string, position: PointCm) => void;
    onEditBed?: (id: string) => void;
  };
  mode?: {
    readOnly?: boolean;
    allowReadOnlyOpen?: boolean;
    allowReadOnlyComposterMove?: boolean;
    showDimensions?: boolean;
    resizing?: boolean;
    correctionBedId?: string;
  };
};

type SelectObject = (id: string | null, options: { openDetails: boolean }) => void;

type CanvasKeyScope = {
  obstacles: readonly { id: string }[];
  selectedId: string | null;
  composter: Composter | undefined;
  openable: Bed | undefined;
  onSelect: SelectObject;
  /** What Enter opens a bed with, and what Alt and an arrow move one with. */
  handlers: Pick<NonNullable<GardenCanvasProps['handlers']>, 'onEditBed' | 'onMoveBed'>;
  /** The selected bed, when Alt and an arrow may move it, and how: the view may be turned a quarter. */
  movable: Bed | undefined;
  turned: boolean;
};

const arrowKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

// One grid step on the screen for each arrow, across and down.
const arrowSteps: Record<string, readonly [number, number]> = {
  ArrowLeft: [-GRID_SIZE_CM, 0],
  ArrowRight: [GRID_SIZE_CM, 0],
  ArrowUp: [0, -GRID_SIZE_CM],
  ArrowDown: [0, GRID_SIZE_CM],
};

export function GardenCanvas({
  dimensions,
  beds,
  composters = noComposters,
  selection,
  camera: cameraInput = noCamera,
  handlers = noHandlers,
  mode = noMode,
}: GardenCanvasProps) {
  const { selectedId, onSelect } = selection;
  const { handle, panning = false } = cameraInput;
  const { onMoveBed, onResizeBed, onResizeBlocked, onMoveComposter, onEditBed } = handlers;
  const { readOnly = false, allowReadOnlyOpen = false, allowReadOnlyComposterMove = false } = mode;
  const { showDimensions = false, resizing = false, correctionBedId } = mode;
  const { t, locale } = useI18n();
  const cropColors = useGardenCropColors(beds);
  const { ref, sizePx } = useElementSize();
  const dark = useDarkMode();
  const colors = canvasPalette(dark);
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
  const select = (id: string | null, openDetails = true) => {
    if (canInteract()) onSelect(id, { openDetails });
  };
  const selected = beds.find((bed) => bed.id === selectedId);
  const composter = composters.find((item) => item.id === selectedId);
  const locked = readOnly || panning || gesturing;
  const canMoveComposter =
    !!onMoveComposter && !correctionBedId && !panning && !gesturing && (!readOnly || allowReadOnlyComposterMove);
  const composterText = composter ? t('composter.selected', { name: composter.name }) : '';
  const description = [
    canvasDescription({ t, locale }, { dimensions, beds, selected, readOnly, onEditBed }),
    composters.length ? t('composter.canvasCount', { count: composters.length }) : '',
    composterText,
  ];
  const canOpen = (bed: Bed) => (!readOnly || allowReadOnlyOpen) && (!correctionBedId || correctionBedId === bed.id);

  return (
    <CropColorIndexContext value={cropColors}>
      <SelectionStatus selectedId={selectedId} text={selectionText({ t, locale }, selected, composterText)} />
      <div
        id={canvasId}
        ref={ref}
        data-editor-drawing
        role="region"
        tabIndex={0}
        aria-label={description.filter(Boolean).join(' ')}
        onKeyDown={(event) =>
          handleCanvasKey(event, {
            obstacles,
            selectedId,
            composter,
            openable: selected && canOpen(selected) ? selected : undefined,
            onSelect,
            handlers,
            movable: !locked && canCommit() ? selected : undefined,
            turned: camera?.rotationDeg === 90,
          })
        }
        className="h-full min-h-0 w-full overflow-hidden bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600 dark:bg-stone-950"
      >
        {camera && (
          <Stage
            ref={stage}
            width={sizePx.widthPx}
            height={sizePx.heightPx}
            className={`touch-none select-none ${stageCursor(panning || !readOnly, gesturing)}`}
            onClick={(event) => {
              if (event.target === event.target.getStage()) select(null);
            }}
            onTap={(event) => {
              if (event.target === event.target.getStage()) select(null);
            }}
          >
            <Layer
              x={camera.xPx}
              y={camera.yPx}
              rotation={camera.rotationDeg}
              scaleX={camera.pixelsPerCm}
              scaleY={camera.pixelsPerCm}
            >
              <GardenGrid {...dimensions} pixelsPerCm={camera.pixelsPerCm} dark={dark} />
              <Rect
                width={dimensions.widthCm}
                height={dimensions.lengthCm}
                stroke={colors.gardenBorder}
                strokeWidth={1.5}
                strokeScaleEnabled={false}
                listening={false}
              />
              <BedDrawing
                key={gesturing ? 'camera' : 'edit'}
                beds={beds}
                selection={{
                  allowReadOnlyOpen,
                  selectedId,
                  onSelect: select,
                  onOpen: (id) => {
                    if (canInteract()) onEditBed?.(id);
                  },
                }}
                context={{
                  garden: dimensions,
                  pixelsPerCm: camera.pixelsPerCm,
                  dark,
                  cameraRotationDeg: camera.rotationDeg,
                }}
                edits={{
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
                }}
                obstacles={{ move: obstacles }}
              />
              {composters.map((item) => (
                <ComposterDrawing
                  key={`${item.id}:${gesturing}`}
                  composter={item}
                  occupied={obstacles}
                  canvas={{ dark, camera, widthPx: sizePx.widthPx }}
                  selected={item.id === selectedId}
                  movable={canMoveComposter}
                  onSelect={(openDetails) => select(item.id, openDetails)}
                  onMove={(position) => {
                    if (canMoveComposter && canCommit()) onMoveComposter?.(item.id, position);
                  }}
                />
              ))}
              {showDimensions && <GardenDimensionGuides dimensions={dimensions} camera={camera} dark={dark} />}
            </Layer>
          </Stage>
        )}
      </div>
    </CropColorIndexContext>
  );
}

function canvasDescription(
  { t, locale }: I18n,
  {
    dimensions,
    beds,
    selected,
    readOnly,
    onEditBed,
  }: {
    dimensions: SizeCm;
    beds: readonly Bed[];
    selected: Bed | undefined;
    readOnly: boolean;
    onEditBed: ((id: string) => void) | undefined;
  },
): string {
  return t(readOnly ? 'editor.canvasGardenReadOnly' : 'editor.canvasGarden', {
    ...formatSides(dimensions, locale),
    count: beds.length,
    selected: selected ? `${selectedBedText({ t, locale }, selected)} ` : '',
    inspect: onEditBed ? `${t('editor.canvasInspect')} ` : '',
    view: t('editor.canvasViewKeys'),
  });
}

const selectionText = (i18n: I18n, bed: Bed | undefined, composterText: string): string =>
  bed ? selectedBedText(i18n, bed) : composterText;

const selectedBedText = ({ t, locale }: I18n, bed: Bed): string =>
  t('editor.canvasSelectedBed', { name: bed.name, ...formatSides(bed, locale) });

function stageCursor(grabbable: boolean, gesturing: boolean): string {
  if (!grabbable) return '';
  return gesturing ? 'cursor-grabbing' : 'cursor-grab active:cursor-grabbing';
}

function handleCanvasKey(event: KeyboardEvent<HTMLDivElement>, scope: CanvasKeyScope) {
  if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.altKey) {
    moveBedByKey(event, scope);
    return;
  }
  const { obstacles, selectedId, composter, openable, onSelect } = scope;
  if (arrowKeys.includes(event.key) && obstacles.length) {
    event.preventDefault();
    const current = obstacles.findIndex((item) => item.id === selectedId);
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    onSelect(obstacles[nextIndex(current, direction, obstacles.length)].id, { openDetails: true });
  } else if (event.key === 'Escape') {
    event.preventDefault();
    onSelect(null, { openDetails: true });
  } else if (event.key === 'Enter' && composter) {
    event.preventDefault();
    onSelect(composter.id, { openDetails: true });
  } else if (event.key === 'Enter' && openable) {
    event.preventDefault();
    scope.handlers.onEditBed?.(openable.id);
  }
}

// Alt and an arrow move the selected bed one grid step the arrow's way on the screen. Where the bed
// may go is the garden's rule, as for a drag: a bed against a border or a neighbour stays.
function moveBedByKey(event: KeyboardEvent<HTMLDivElement>, { movable, turned, handlers }: CanvasKeyScope) {
  const step = arrowSteps[event.key];
  const { onMoveBed } = handlers;
  if (!step || !movable || !onMoveBed) return;
  event.preventDefault();
  const [across, down] = step;
  // In a view turned a quarter, the garden's length runs to the left and its width down.
  onMoveBed(movable.id, {
    xCm: movable.xCm + (turned ? down : across),
    yCm: movable.yCm + (turned ? -across : down),
  });
}

function nextIndex(current: number, direction: 1 | -1, length: number): number {
  if (current >= 0) return (current + direction + length) % length;
  return direction === 1 ? 0 : length - 1;
}
