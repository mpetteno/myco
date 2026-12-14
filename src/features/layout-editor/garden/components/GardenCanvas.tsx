import type Konva from 'konva';
import { useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { Layer, Rect, Stage } from 'react-konva';

import type { Bed, BedBounds } from '@/domain/layout/bed';
import type { BedPosition } from '@/domain/layout/bedMovement';
import { composterBounds } from '@/domain/layout/composter';
import type { Composter } from '@/domain/layout/composter';
import type { GardenDimensions } from '@/domain/layout/garden';
import { ComposterDrawing } from '@/features/composters/components/ComposterDrawing';
import { BedDrawing } from '@/features/layout-editor/bed/components/drawing/BedDrawing';
import { usePlanCamera } from '@/features/layout-editor/camera/hooks/usePlanCamera';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { getLayoutBounds } from '@/features/layout-editor/garden/utils/gardenViewport';
import { CropColorContext, useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { useDarkMode } from '@/shared/hooks/useDarkMode';
import { useElementSize } from '@/shared/hooks/useElementSize';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { canvasPalette } from '@/shared/theme/canvasPalette';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';

import { GardenDimensionGuides } from './GardenDimensionGuides';
import { GardenGrid } from './GardenGrid';

export const gardenCanvasId = 'garden-canvas';

const noComposters: Composter[] = [];

const noCamera = {};

const noMode = {};

type GardenCanvasProps = {
  dimensions: GardenDimensions | null;
  beds: readonly Bed[];
  composters?: readonly Composter[];
  selection: { selectedId: string | null; onSelect: SelectObject };
  camera?: { command?: CameraCommand; panning?: boolean };
  handlers: {
    onMoveBed: (bedId: string, position: BedPosition) => void;
    onResizeBed: (bedId: string, bounds: BedBounds) => void;
    onResizeBlocked?: (message: string | null) => void;
    onMoveComposter?: (id: string, position: BedPosition) => void;
    onEditBed: (id: string) => void;
    onSetup: () => void;
  };
  mode?: {
    readOnly?: boolean;
    allowReadOnlyOpen?: boolean;
    allowReadOnlyComposterMove?: boolean;
    showDimensions?: boolean;
    resizing?: boolean;
    editableBedId?: string;
  };
};

type SelectObject = (id: string | null, options: { activate: boolean }) => void;

type CanvasKeyScope = {
  occupied: readonly { id: string }[];
  selectedId: string | null;
  bin: Composter | undefined;
  openable: Bed | undefined;
  onSelect: SelectObject;
  onEditBed: (id: string) => void;
};

const arrowKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

export function GardenCanvas({
  dimensions,
  beds,
  composters = noComposters,
  selection,
  camera: cameraInput = noCamera,
  handlers,
  mode = noMode,
}: GardenCanvasProps) {
  const { selectedId, onSelect } = selection;
  const { command: cameraCommand, panning = false } = cameraInput;
  const { onMoveBed, onResizeBed, onResizeBlocked, onMoveComposter, onEditBed, onSetup } = handlers;
  const { readOnly = false, allowReadOnlyOpen = false, allowReadOnlyComposterMove = false } = mode;
  const { showDimensions = false, resizing = false, editableBedId } = mode;
  const { t } = useI18n();
  const cropColors = useGardenCropColors(beds);
  const { ref, sizePx } = useElementSize();
  const dark = useDarkMode();
  const colors = canvasPalette(dark);
  const stage = useRef<Konva.Stage>(null);
  const canvasId = useScopedId(gardenCanvasId);
  const bins = composters.map(composterBounds);
  const occupied = [...beds, ...bins];
  const layoutBounds = dimensions && bins.length ? getLayoutBounds(dimensions, bins) : undefined;
  const camera = usePlanCamera(
    { element: ref, stage },
    { dimensions, targets: occupied, size: sizePx, layoutBounds },
    { command: cameraCommand, panning },
  );
  const { view } = camera;
  const canInteract = () => !panning && !camera.blocked.current && Date.now() >= camera.suppressClickUntil.current;
  const select = (id: string | null, activate = true) => {
    if (canInteract()) onSelect(id, { activate });
  };
  const selected = beds.find((bed) => bed.id === selectedId);
  const bin = composters.find((item) => item.id === selectedId);
  const locked = readOnly || panning || camera.gesturing;
  const canMoveComposter =
    !!onMoveComposter && !editableBedId && !panning && !camera.gesturing && (!readOnly || allowReadOnlyComposterMove);
  const description = canvasDescription(t, { dimensions, beds, selected, readOnly });
  const canOpen = (bed: Bed) => (!readOnly || allowReadOnlyOpen) && (!editableBedId || editableBedId === bed.id);

  return (
    <CropColorContext value={cropColors}>
      <div
        id={canvasId}
        ref={ref}
        role={dimensions ? 'region' : undefined}
        tabIndex={dimensions ? 0 : undefined}
        aria-label={[
          description,
          composters.length ? t('composter.canvasCount', { count: composters.length }) : '',
          bin ? t('composter.selected', { name: bin.name }) : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onKeyDown={(event) =>
          handleCanvasKey(event, {
            occupied,
            selectedId,
            bin,
            openable: selected && canOpen(selected) ? selected : undefined,
            onSelect,
            onEditBed,
          })
        }
        className="h-full min-h-0 w-full overflow-hidden bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600 dark:bg-stone-950"
      >
        {dimensions && view && (
          <Stage
            ref={stage}
            width={sizePx.width}
            height={sizePx.height}
            className={`touch-none select-none ${stageCursor(panning || !readOnly, camera.gesturing)}`}
            onClick={(event) => {
              if (event.target === event.target.getStage()) select(null);
            }}
            onTap={(event) => {
              if (event.target === event.target.getStage()) select(null);
            }}
          >
            <Layer
              x={view.xPx}
              y={view.yPx}
              rotation={view.rotationDeg}
              scaleX={view.pixelsPerCm}
              scaleY={view.pixelsPerCm}
            >
              <GardenGrid {...dimensions} pixelsPerCm={view.pixelsPerCm} dark={dark} />
              <Rect
                width={dimensions.widthCm}
                height={dimensions.lengthCm}
                stroke={colors.gardenBorder}
                strokeWidth={1.5}
                strokeScaleEnabled={false}
                listening={false}
              />
              <BedDrawing
                key={camera.gesturing ? 'camera' : 'edit'}
                beds={beds}
                selection={{
                  allowReadOnlyOpen,
                  selectedId,
                  onSelect: select,
                  onOpen: (id) => {
                    if (canInteract()) onEditBed(id);
                  },
                }}
                scene={{ garden: dimensions, pixelsPerCm: view.pixelsPerCm, dark, viewRotationDeg: view.rotationDeg }}
                edits={{
                  readOnly: locked,
                  editableBedId,
                  resizeEnabled: resizing,
                  onMove: (id, position) => {
                    if (!readOnly && !panning && !camera.blocked.current) onMoveBed(id, position);
                  },
                  onResize: (id, bounds) => {
                    if (!readOnly && !panning && !camera.blocked.current) onResizeBed(id, bounds);
                  },
                  onResizeBlocked,
                }}
                obstacles={{ move: occupied }}
              />
              {composters.map((item) => (
                <ComposterDrawing
                  key={`${item.id}:${camera.gesturing}`}
                  bin={item}
                  occupied={occupied}
                  dark={dark}
                  view={view}
                  canvasWidthPx={sizePx.width}
                  selected={item.id === selectedId}
                  movable={canMoveComposter}
                  onSelect={(activate) => select(item.id, activate)}
                  onMove={(position) => {
                    if (canMoveComposter && !camera.blocked.current) onMoveComposter?.(item.id, position);
                  }}
                />
              ))}
              {showDimensions && <GardenDimensionGuides dimensions={dimensions} view={view} dark={dark} />}
            </Layer>
          </Stage>
        )}
        {!dimensions && <SetupPrompt onSetup={onSetup} />}
      </div>
    </CropColorContext>
  );
}

function SetupPrompt({ onSetup }: { onSetup: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex h-full items-center justify-center">
      <div className="max-w-xs space-y-2 p-6 text-center">
        <p className="font-medium">{t('editor.startGarden')}</p>
        <Hint size="sm" className="leading-relaxed">
          {t('editor.gardenSizeHelp')}
        </Hint>
        <button
          type="button"
          onClick={onSetup}
          className="mt-2 min-h-12 cursor-pointer rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-green-600 dark:bg-green-500 dark:text-green-950"
        >
          {t('editor.setGardenSize')}
        </button>
      </div>
    </div>
  );
}

function canvasDescription(
  t: Translator,
  {
    dimensions,
    beds,
    selected,
    readOnly,
  }: {
    dimensions: GardenDimensions | null;
    beds: readonly Bed[];
    selected: Bed | undefined;
    readOnly: boolean;
  },
): string {
  if (!dimensions) return t('editor.gardenPreviewEmpty');
  return t(readOnly ? 'editor.canvasGardenReadOnly' : 'editor.canvasGarden', {
    width: dimensions.widthCm,
    length: dimensions.lengthCm,
    count: beds.length,
    beds: t(beds.length === 1 ? 'editor.bedSingular' : 'editor.bedPlural'),
    selected: selected
      ? t('editor.canvasSelectedBed', { name: selected.name, width: selected.widthCm, length: selected.lengthCm })
      : '',
  });
}

function stageCursor(grabbable: boolean, gesturing: boolean): string {
  if (!grabbable) return '';
  return gesturing ? 'cursor-grabbing' : 'cursor-grab active:cursor-grabbing';
}

function handleCanvasKey(event: KeyboardEvent<HTMLDivElement>, scope: CanvasKeyScope) {
  if (event.target !== event.currentTarget || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const { occupied, selectedId, bin, openable, onSelect } = scope;
  if (arrowKeys.includes(event.key) && occupied.length) {
    event.preventDefault();
    const current = occupied.findIndex((item) => item.id === selectedId);
    const direction = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    onSelect(occupied[nextIndex(current, direction, occupied.length)].id, { activate: true });
  } else if (event.key === 'Escape') {
    event.preventDefault();
    onSelect(null, { activate: true });
  } else if (event.key === 'Enter' && bin) {
    event.preventDefault();
    onSelect(bin.id, { activate: true });
  } else if (event.key === 'Enter' && openable) {
    event.preventDefault();
    scope.onEditBed(openable.id);
  }
}

function nextIndex(current: number, direction: 1 | -1, length: number): number {
  if (current >= 0) return (current + direction + length) % length;
  return direction === 1 ? 0 : length - 1;
}
