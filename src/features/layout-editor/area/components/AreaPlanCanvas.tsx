import type Konva from 'konva';
import { useMemo, useRef, useState } from 'react';
import { Layer, Rect, Stage } from 'react-konva';

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { getEditorAreaMeasurements } from '@/domain/layout/areaGapMeasurements';
import { areaMulchPlan, rowAreas } from '@/domain/layout/areaPlan';
import type { BedAreaPlan, PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { handleAreaCanvasKey } from '@/features/layout-editor/area/utils/areaCanvasKeyboard';
import { getAreaViewport } from '@/features/layout-editor/area/utils/areaViewport';
import type { AreaFocus } from '@/features/layout-editor/area/utils/areaViewport';
import { BedDrawing } from '@/features/layout-editor/bed/components/drawing/BedDrawing';
import { usePlanCamera } from '@/features/layout-editor/camera/hooks/usePlanCamera';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { GardenGrid } from '@/features/layout-editor/garden/components/GardenGrid';
import { MulchMarks } from '@/features/layout-editor/mulch/components/MulchMarks';
import { AreaCanvasInfo } from '@/features/layout-editor/planting/components/AreaCanvasInfo';
import { AreaRowDistanceGuides } from '@/features/layout-editor/planting/components/AreaRowDistanceGuides';
import { BedAreaBoundaryMarks } from '@/features/layout-editor/planting/components/BedAreaBoundaryMarks';
import { PlantingMarks } from '@/features/layout-editor/planting/components/PlantingMarks';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { plantAtPointer } from '@/features/layout-editor/planting/utils/plantSelection';
import type { PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';
import { useChanged } from '@/shared/hooks/useChanged';
import { useDarkMode } from '@/shared/hooks/useDarkMode';
import { useElementSize } from '@/shared/hooks/useElementSize';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { canvasPalette } from '@/shared/theme/canvasPalette';
import { useScopedId } from '@/shared/ui/FieldScope';

import { AreaSurfaceMarks } from './AreaSurfaceMarks';

type Props = {
  bed: Bed;
  plan: BedAreaPlan;
  selectedId: string | null;
  onSelect: (id: string | null, options?: { activate?: boolean }) => void;
  onBounds: (id: string, bounds: BedBounds) => void;
  onOpenArea?: (focus: AreaFocus) => void;
  focus?: AreaFocus;
  focusZoom?: number;
  readOnly?: boolean;
  resizing?: boolean;
  cameraCommand?: CameraCommand;
  panning?: boolean;
  keyboardSelection?: boolean;
  plantSelection?: PlantCanvasSelection;
};

const rectangles = (plan: BedAreaPlan, t: Translator, display: CatalogueText): Bed[] =>
  plan.areas.map((area) => ({ ...area, name: display.area(area, t) }));

export function AreaPlanCanvas({
  bed,
  plan,
  selectedId,
  onSelect,
  onBounds,
  onOpenArea,
  focus,
  focusZoom = 0.8,
  readOnly = false,
  resizing = false,
  cameraCommand,
  panning = false,
  keyboardSelection = false,
  plantSelection,
}: Props) {
  const { t } = useI18n();
  const canvasId = useScopedId('bed-area-canvas');
  const display = useCatalogueText();
  const { ref, sizePx } = useElementSize(),
    dark = useDarkMode(),
    colors = canvasPalette(dark);
  const stage = useRef<Konva.Stage>(null);
  const camera = usePlanCamera(ref, stage, bed, plan.areas, sizePx, cameraCommand, panning);
  const focalArea = plan.areas.find((area) => area.id === focus?.id);
  const view = focalArea ? getAreaViewport(focalArea, sizePx, focusZoom) : camera.view;
  const [transient, setTransient] = useState<Bed | null>(null);
  if (useChanged([camera.gesturing]) && camera.gesturing) setTransient(null);
  const beds = useMemo(() => rectangles(plan, t, display), [plan, t, display]);
  const visible = useMemo(() => (focus ? beds.filter((area) => area.id === focus.id) : beds), [beds, focus?.id]);
  const keyboardEnabled = !focus && (!readOnly || keyboardSelection);
  const shown =
    transient?.id === selectedId
      ? { ...plan, areas: resizePlanAreas(plan, transient.id, transient, bed) ?? plan.areas }
      : plan;
  const cropColors = useGardenCropColors([{ ...bed, areaPlan: shown }]);
  const rows = rowAreas(shown),
    mulch = areaMulchPlan(shown);
  const preview = rows.length
    ? previewPlanting(shown, bed, cropColors)
    : { points: [], rowGuides: [], counts: [], error: null };
  const selected = shown.areas.find((area) => area.id === selectedId),
    index = rows.findIndex((area) => area.id === selectedId);
  const row: PatternRowArea | undefined = rows[index],
    measurements = row ? getEditorAreaMeasurements(shown, row, bed, shown.areas) : [];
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
      {row ? (
        <AreaCanvasInfo
          area={row}
          index={index}
          measurements={measurements}
          label={selected ? display.area(selected, t) : undefined}
        />
      ) : (
        <div className="flex h-12 shrink-0 flex-col justify-center border-b border-stone-200 bg-white px-4 text-sm dark:border-stone-800 dark:bg-stone-900">
          <p className="truncate font-medium">{selected ? display.area(selected, t) : t('editor.selectArea')}</p>
          <p className="h-4 truncate text-xs text-stone-600 dark:text-stone-400">
            {selected
              ? `${selected.widthCm} × ${selected.lengthCm} cm · ${selected.kind === 'broadcast' ? t('editor.broadcast') : t('editor.unplanted')}${selected.purpose === 'green_manure' ? ` · ${t('editor.greenManure')}` : ''}`
              : t('editor.canvasHelp')}
          </p>
        </div>
      )}
      <div
        ref={ref}
        id={keyboardEnabled ? canvasId : undefined}
        role={keyboardEnabled ? 'region' : 'img'}
        tabIndex={keyboardEnabled ? 0 : undefined}
        aria-label={`${t('editor.canvasArea', { name: bed.name, width: bed.widthCm, length: bed.lengthCm, areas: plan.areas.length, plants: preview.points.length })}${keyboardEnabled ? ` ${t('editor.canvasAreaKeys')}` : ''}`}
        onKeyDown={
          keyboardEnabled && !panning && !plantSelection?.areaId
            ? (event) => handleAreaCanvasKey(event, visible, selectedId, onSelect)
            : undefined
        }
        className={`min-h-0 flex-1 touch-none overflow-hidden bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600 dark:bg-stone-950 ${panning ? (camera.gesturing ? 'cursor-grabbing' : 'cursor-grab') : ''}`}
      >
        {view && (
          <Stage
            ref={stage}
            width={sizePx.width}
            height={sizePx.height}
            className="touch-none select-none"
            onClick={tapCanvas}
            onTap={tapCanvas}
          >
            <Layer
              x={view.xPx}
              y={view.yPx}
              rotation={view.rotationDeg}
              scaleX={view.pixelsPerCm}
              scaleY={view.pixelsPerCm}
            >
              <Rect
                width={bed.widthCm}
                height={bed.lengthCm}
                fill={colors.soil}
                stroke={colors.bedBorder}
                strokeWidth={1 / view.pixelsPerCm}
                listening={false}
              />
              <BedDrawing
                key={camera.gesturing ? 'camera' : 'edit'}
                beds={visible}
                garden={bed}
                pixelsPerCm={view.pixelsPerCm}
                dark={dark}
                viewRotationDeg={view.rotationDeg}
                readOnly={readOnly || panning || camera.gesturing}
                resizeEnabled={resizing}
                obstacles={beds}
                resizeObstacles={[]}
                showLabels={false}
                showDistanceGuides={!row}
                canResize={(next) => !!resizePreview(next)}
                resizePreview={resizePreview}
                selectedBedId={selectedId}
                onSelectBed={select}
                onPreviewBed={setTransient}
                onOpenBed={
                  focus || plantSelection
                    ? undefined
                    : (id) => {
                        select(id);
                        onOpenArea?.({ kind: 'planting', id });
                      }
                }
                surfaceOverlay={
                  <>
                    <AreaSurfaceMarks plan={shown} pixelsPerCm={view.pixelsPerCm} dark={dark} />
                    <MulchMarks
                      plan={mulch}
                      points={preview.points}
                      bed={bed}
                      pixelsPerCm={view.pixelsPerCm}
                      bounds={focalArea}
                    />
                    <GardenGrid
                      widthCm={bed.widthCm}
                      lengthCm={bed.lengthCm}
                      pixelsPerCm={view.pixelsPerCm}
                      dark={dark}
                      surface="bed"
                    />
                  </>
                }
                contentOverlay={
                  <>
                    <BedAreaBoundaryMarks
                      bed={{ ...bed, areaPlan: shown }}
                      pixelsPerCm={view.pixelsPerCm}
                      dark={dark}
                    />
                    <PlantingMarks
                      dark={dark}
                      points={preview.points}
                      rowGuides={preview.rowGuides}
                      pixelsPerCm={view.pixelsPerCm}
                      showRows
                      selection={
                        plantSelection?.areaId ? { areaIndex: index, positions: plantSelection.positions } : undefined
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
                }
                onMoveBed={(id, position) => {
                  const area = beds.find((item) => item.id === id);
                  if (area) commit(id, { ...area, ...position });
                }}
                onResizeBed={commit}
              />
            </Layer>
          </Stage>
        )}
      </div>
    </section>
  );
}
