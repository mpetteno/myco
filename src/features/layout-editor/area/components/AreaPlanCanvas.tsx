import type Konva from 'konva';
import { useMemo, useRef } from 'react';

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { mulchedAreas } from '@/domain/layout/areaPlan';
import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import { usePlanCamera } from '@/features/canvas/hooks/usePlanCamera';
import type { CameraHandle } from '@/features/canvas/utils/cameraHandle';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useAreaCanvasScene } from '@/features/layout-editor/area/hooks/useAreaCanvasScene';
import { handleAreaCanvasKey } from '@/features/layout-editor/area/utils/areaCanvasKeyboard';
import { BedDrawing } from '@/features/layout-editor/bed/components/drawing/BedDrawing';
import { GardenGrid } from '@/features/layout-editor/garden/components/GardenGrid';
import { MulchMarks } from '@/features/layout-editor/mulch/components/MulchMarks';
import { AreaRowDistanceGuides } from '@/features/layout-editor/planting/components/AreaRowDistanceGuides';
import { BedAreaBoundaryMarks } from '@/features/layout-editor/planting/components/BedAreaBoundaryMarks';
import { PlantingMarks } from '@/features/layout-editor/planting/components/PlantingMarks';
import { plantAtPointer } from '@/features/layout-editor/planting/utils/plantSelection';
import type { PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';
import { useDarkMode } from '@/shared/hooks/useDarkMode';
import { useElementSize } from '@/shared/hooks/useElementSize';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

import { AreaCanvasHeader } from './AreaCanvasHeader';
import { AreaCanvasStage } from './AreaCanvasStage';
import { AreaSurfaceMarks } from './AreaSurfaceMarks';

/** An area opened from the drawing, and whether its planting or its mulch is meant. */
export type AreaFocus = { kind: 'planting' | 'mulch'; id: string };

/** Which area is selected, and who hears a new selection. */
export type AreaCanvasSelection = {
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null, options?: { activate?: boolean }) => void;
  /** Arrow keys move between areas even when the drawing is read-only. */
  readonly keyboard?: boolean;
};

/** What the drawing reports: a moved or resized area, and an area opened with a double tap. A read-only drawing needs neither. */
export type AreaCanvasHandlers = {
  readonly onBounds?: (id: string, bounds: BedBounds) => void;
  readonly onOpenArea?: (focus: AreaFocus) => void;
};

/** The screen's camera handle, when it has camera controls, and whether a drag pans the view instead of editing. */
export type AreaCanvasCamera = {
  readonly handle?: CameraHandle;
  readonly panning?: boolean;
};

/** Whether areas can be changed at all, and whether their resize handles show. */
export type AreaCanvasMode = {
  readonly readOnly?: boolean;
  readonly resizing?: boolean;
};

type Props = {
  bed: Bed;
  plan: BedAreaPlan;
  selection: AreaCanvasSelection;
  handlers?: AreaCanvasHandlers;
  camera?: AreaCanvasCamera;
  mode?: AreaCanvasMode;
  plantSelection?: PlantCanvasSelection;
};

/** A bed's areas drawn on the canvas, with their plants, mulch and guides: edited, or read-only. */
export function AreaPlanCanvas({ bed, plan, selection, handlers, camera: cameraInput, mode, plantSelection }: Props) {
  const { selectedId, onSelect, keyboard: keyboardSelection = false } = selection;
  const { onBounds, onOpenArea } = handlers ?? {};
  const { handle, panning = false } = cameraInput ?? {};
  const { readOnly = false, resizing = false } = mode ?? {};
  const { t } = useI18n();
  const canvasId = useScopedId('bed-area-canvas');
  const display = useCatalogueText();
  const { ref, sizePx } = useElementSize(),
    dark = useDarkMode();
  const stage = useRef<Konva.Stage>(null);
  const camera = usePlanCamera(
    { element: ref, stage },
    { dimensions: bed, targets: plan.areas, size: sizePx },
    { handle, panning },
  );
  const view = camera.view;
  const { setTransient, shown, preview, cropColor, selected, index, row, measurements } = useAreaCanvasScene(
    { plan, bed, selectedId },
    camera.gesturing,
  );
  const beds = useMemo(() => rectangles(plan, t, display), [plan, t, display]);
  const keyboardEnabled = !readOnly || keyboardSelection;
  const { canInteract, canCommit } = camera;
  const select = (id: string | null, activate = true) => {
    if (!plantSelection?.areaId && canInteract()) onSelect(id, { activate });
  };
  const commit = (id: string, bounds: BedBounds) => {
    if (canCommit() && !readOnly) onBounds?.(id, bounds);
  };
  function tapCanvas(event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    if (plantSelection?.areaId) {
      const pointer = event.target.getStage()?.getPointerPosition();
      if (!view || !pointer || !canInteract()) return;
      const id = plantAtPointer(preview.points, row?.id ?? '', pointer, view);
      if (id) plantSelection.onToggle(id);
    } else if (event.target === event.target.getStage()) select(null);
  }
  const drawnBed = { ...bed, areaPlan: shown };
  function resizePreview(next: Bed) {
    const areas = resizePlanAreas(plan, next.id, next, bed);
    return areas && rectangles({ ...plan, areas }, t, display);
  }
  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <AreaCanvasHeader row={row} index={index} measurements={measurements} selected={selected} />
      <div
        ref={ref}
        data-editor-drawing
        id={keyboardEnabled ? canvasId : undefined}
        role={keyboardEnabled ? 'region' : 'img'}
        tabIndex={keyboardEnabled ? 0 : undefined}
        aria-label={`${t('editor.canvasArea', { name: bed.name, width: bed.widthCm, length: bed.lengthCm, areas: plan.areas.length, plants: preview.points.length })}${keyboardEnabled ? ` ${t('editor.canvasAreaKeys')}` : ''}`}
        onKeyDown={
          keyboardEnabled && !panning && !plantSelection?.areaId
            ? (event) => handleAreaCanvasKey(event, beds, selectedId, onSelect)
            : undefined
        }
        className={`min-h-0 flex-1 touch-none overflow-hidden bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600 dark:bg-stone-950 ${panCursor(panning, camera.gesturing)}`}
      >
        {view && (
          <AreaCanvasStage stage={stage} size={sizePx} view={view} bed={bed} dark={dark} onTap={tapCanvas}>
            <BedDrawing
              key={camera.gesturing ? 'camera' : 'edit'}
              beds={beds}
              scene={{ garden: bed, pixelsPerCm: view.pixelsPerCm, dark, viewRotationDeg: view.rotationDeg }}
              edits={{
                readOnly: readOnly || panning || camera.gesturing,
                resizeEnabled: resizing,
                canResize: (next) => !!resizePreview(next),
                resizePreview,
                onMove: (id, position) => {
                  const area = beds.find((item) => item.id === id);
                  if (area) commit(id, { ...area, ...position });
                },
                onResize: commit,
              }}
              obstacles={{ move: beds, resize: [] }}
              aids={{ showLabels: false, showDistanceGuides: !row }}
              selection={{
                selectedId,
                onSelect: select,
                onPreview: setTransient,
                onOpen: plantSelection
                  ? undefined
                  : (id) => {
                      select(id);
                      onOpenArea?.({ kind: 'planting', id });
                    },
              }}
              overlays={{
                surface: (
                  <>
                    <AreaSurfaceMarks plan={shown} pixelsPerCm={view.pixelsPerCm} dark={dark} />
                    <MulchMarks
                      areas={mulchedAreas(shown)}
                      points={preview.points}
                      bed={bed}
                      pixelsPerCm={view.pixelsPerCm}
                    />
                    <GardenGrid
                      widthCm={bed.widthCm}
                      lengthCm={bed.lengthCm}
                      pixelsPerCm={view.pixelsPerCm}
                      dark={dark}
                      surface="bed"
                    />
                  </>
                ),
                content: (
                  <>
                    <BedAreaBoundaryMarks bed={drawnBed} pixelsPerCm={view.pixelsPerCm} dark={dark} />
                    <PlantingMarks
                      dark={dark}
                      points={preview.points}
                      rowGuides={preview.rowGuides}
                      pixelsPerCm={view.pixelsPerCm}
                      cropColor={cropColor}
                      showRows
                      selection={
                        plantSelection?.areaId
                          ? { areaId: row?.id ?? '', positions: plantSelection.positions }
                          : undefined
                      }
                    />
                    {row && (
                      <AreaRowDistanceGuides
                        measurements={measurements}
                        bed={bed}
                        pixelsPerCm={view.pixelsPerCm}
                        dark={dark}
                        viewRotationDeg={view.rotationDeg}
                      />
                    )}
                  </>
                ),
              }}
            />
          </AreaCanvasStage>
        )}
      </div>
    </section>
  );
}

const rectangles = (plan: BedAreaPlan, t: Translator, display: CatalogueText): Bed[] =>
  plan.areas.map((area) => ({ ...area, name: display.area(area, t) }));

// The pointer while panning: a closed hand during a drag, an open one otherwise.
function panCursor(panning: boolean, gesturing: boolean): string {
  if (!panning) return '';
  return gesturing ? 'cursor-grabbing' : 'cursor-grab';
}
