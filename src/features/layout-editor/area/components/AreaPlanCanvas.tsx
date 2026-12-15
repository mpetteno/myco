import type Konva from 'konva';
import { useMemo, useRef } from 'react';

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useAreaCanvasScene } from '@/features/layout-editor/area/hooks/useAreaCanvasScene';
import type {
  AreaCanvasCamera,
  AreaCanvasFocus,
  AreaCanvasHandlers,
  AreaCanvasMode,
  AreaCanvasSelection,
} from '@/features/layout-editor/area/types/areaCanvas';
import { handleAreaCanvasKey } from '@/features/layout-editor/area/utils/areaCanvasKeyboard';
import { getAreaViewport } from '@/features/layout-editor/area/utils/areaViewport';
import { BedDrawing } from '@/features/layout-editor/bed/components/drawing/BedDrawing';
import { usePlanCamera } from '@/features/layout-editor/camera/hooks/usePlanCamera';
import { plantAtPointer } from '@/features/layout-editor/planting/utils/plantSelection';
import type { PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';
import { useDarkMode } from '@/shared/hooks/useDarkMode';
import { useElementSize } from '@/shared/hooks/useElementSize';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

import { AreaCanvasHeader } from './AreaCanvasHeader';
import { AreaCanvasStage } from './AreaCanvasStage';
import { AreaContentOverlay } from './AreaContentOverlay';
import { AreaSurfaceOverlay } from './AreaSurfaceOverlay';

// How much of the view a zoomed-onto area fills when no zoom is given.
const DEFAULT_FOCUS_ZOOM = 0.8;

type Props = {
  bed: Bed;
  plan: BedAreaPlan;
  selection: AreaCanvasSelection;
  handlers: AreaCanvasHandlers;
  camera?: AreaCanvasCamera;
  mode?: AreaCanvasMode;
  focus?: AreaCanvasFocus;
  plantSelection?: PlantCanvasSelection;
};

export function AreaPlanCanvas({
  bed,
  plan,
  selection,
  handlers,
  camera: cameraInput,
  mode,
  focus,
  plantSelection,
}: Props) {
  const { selectedId, onSelect, keyboard: keyboardSelection = false } = selection;
  const { onBounds, onOpenArea } = handlers;
  const { command: cameraCommand, panning = false } = cameraInput ?? {};
  const { readOnly = false, resizing = false } = mode ?? {};
  const focusId = focus?.area.id;
  const { t } = useI18n();
  const canvasId = useScopedId('bed-area-canvas');
  const display = useCatalogueText();
  const { ref, sizePx } = useElementSize(),
    dark = useDarkMode();
  const stage = useRef<Konva.Stage>(null);
  const camera = usePlanCamera(
    { element: ref, stage },
    { dimensions: bed, targets: plan.areas, size: sizePx },
    { command: cameraCommand, panning },
  );
  const focalArea = plan.areas.find((area) => area.id === focusId);
  const view = focalArea ? getAreaViewport(focalArea, sizePx, focus?.zoom ?? DEFAULT_FOCUS_ZOOM) : camera.view;
  const { setTransient, shown, preview, selected, index, row, measurements } = useAreaCanvasScene(
    { plan, bed, selectedId },
    camera.gesturing,
  );
  const beds = useMemo(() => rectangles(plan, t, display), [plan, t, display]);
  const visible = useMemo(
    () => (focusId !== undefined ? beds.filter((area) => area.id === focusId) : beds),
    [beds, focusId],
  );
  const keyboardEnabled = !focus && (!readOnly || keyboardSelection);
  const canInteract = () =>
    !focus && !panning && !camera.blocked.current && Date.now() >= camera.suppressClickUntil.current;
  const select = (id: string | null, activate = true) => {
    if (!plantSelection?.areaId && canInteract()) onSelect(id, { activate });
  };
  const commit = (id: string, bounds: BedBounds) => {
    if (!camera.blocked.current && !panning && !readOnly) onBounds(id, bounds);
  };
  function tapCanvas(event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    if (plantSelection?.areaId) {
      const pointer = event.target.getStage()?.getPointerPosition();
      if (!view || !pointer || !canInteract()) return;
      const id = plantAtPointer(preview.points, index, pointer, view);
      if (id) plantSelection.onToggle(id);
    } else if (event.target === event.target.getStage()) select(null);
  }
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
            ? (event) => handleAreaCanvasKey(event, visible, selectedId, onSelect)
            : undefined
        }
        className={`min-h-0 flex-1 touch-none overflow-hidden bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600 dark:bg-stone-950 ${panCursor(panning, camera.gesturing)}`}
      >
        {view && (
          <AreaCanvasStage stage={stage} size={sizePx} view={view} bed={bed} dark={dark} onTap={tapCanvas}>
            <BedDrawing
              key={camera.gesturing ? 'camera' : 'edit'}
              beds={visible}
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
                onOpen:
                  focus || plantSelection
                    ? undefined
                    : (id) => {
                        select(id);
                        onOpenArea?.({ kind: 'planting', id });
                      },
              }}
              overlays={{
                surface: (
                  <AreaSurfaceOverlay
                    plan={shown}
                    bed={bed}
                    points={preview.points}
                    view={view}
                    dark={dark}
                    bounds={focalArea}
                  />
                ),
                content: (
                  <AreaContentOverlay
                    bed={bed}
                    plan={shown}
                    preview={preview}
                    view={view}
                    dark={dark}
                    selection={
                      plantSelection?.areaId ? { areaIndex: index, positions: plantSelection.positions } : undefined
                    }
                    rowMeasurements={row ? measurements : null}
                  />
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
