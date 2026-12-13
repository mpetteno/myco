import { useI18n } from '../../shared/i18n/I18nProvider';
import { useGardenCropColors } from './CropColorContext';
import { BedAreaBoundaryMarks } from './BedAreaBoundaryMarks';
import { canvasPalette } from '../appearance/canvasPalette';
import { useMemo, useRef, useState } from 'react';
import type Konva from 'konva';
import { Layer, Rect, Stage } from 'react-konva';
import { useElementSize } from '../../shared/hooks/useElementSize';
import { useDarkMode } from '../../shared/hooks/useDarkMode';
import type { Bed, BedBounds } from '../beds/bed';
import { BedDrawing } from '../beds/BedDrawing';
import { usePlanCamera } from '../plan-camera/usePlanCamera';
import type { CameraCommand } from '../plan-camera/planCamera';
import { GardenGrid } from '../garden/GardenGrid';
import { areaBeds } from './plantingAreas';
import type { BedPlantingPlan } from './plantingPlan';
import { previewPlanting } from './plantingGeometry';
import { PlantingMarks } from './PlantingMarks';
import { resizePlantingAreas } from './areaResize';
import { resizeAreas } from '../area-editor/resizeAreas';
import { getEditorAreaMeasurements } from './areaGapMeasurements';
import { AreaRowDistanceGuides } from './AreaRowDistanceGuides';
import { AreaCanvasInfo } from './AreaCanvasInfo';
import type { BedMulchPlan } from '../mulch/mulchPlan';
import type { MulchLayerPreview } from '../mulch/mulchRendering';
import { MulchMarks } from '../mulch/MulchMarks';
import { MulchCanvasInfo } from '../mulch/MulchCanvasInfo';
import { mulchAreaBeds } from '../mulch/mulchAreas';
import { getAreaViewport } from '../area-editor/areaViewport';
import type { AreaFocus } from '../area-editor/areaViewport';
import { handleAreaCanvasKey } from '../area-editor/areaCanvasKeyboard';
import { useScopedId } from '../../shared/ui/FieldScope';

import { plantAtPointer } from './plantSelection';
import type { PlantCanvasSelection } from './plantSelection';

type BedPlanCanvasProps = { bed: Bed; plan: BedPlantingPlan; selectedId: string | null;
  onSelect: (id: string | null, activate?: boolean) => void; onBounds: (id: string, bounds: BedBounds) => void; onOpenArea?: (focus: AreaFocus) => void;
  editingMulch: boolean; navigation?: { command?: CameraCommand; panning: boolean }; focus?: AreaFocus; focusZoom?: number; readOnly?: boolean;
  keyboardSelection?: boolean; plantSelection?: PlantCanvasSelection;
  mulch: { plan: BedMulchPlan; selectedId: string | null; preview: MulchLayerPreview;
    onSelect: (id: string | null, activate?: boolean) => void; onBounds: (id: string, bounds: BedBounds) => void } };

export function BedPlanCanvas({ bed, plan, selectedId, onSelect, onBounds, onOpenArea, mulch, editingMulch, navigation, focus, focusZoom = 1, readOnly = false, keyboardSelection = false, plantSelection }: BedPlanCanvasProps) {
  const { t } = useI18n();
  const canvasId = useScopedId('bed-area-canvas');
  const { ref, sizePx } = useElementSize();
  const dark = useDarkMode();
  const colors = canvasPalette(dark);
  const focalArea = focus?.kind === 'mulch' ? mulch.plan.areas.find((area) => area.id === focus.id) : plan.areas.find((area) => area.id === focus?.id);
  const [transient, setTransient] = useState<Bed | null>(null);
  const activeId = editingMulch ? mulch.selectedId : selectedId;
  const onSelectArea = editingMulch ? mulch.onSelect : onSelect;
  const keyboardEnabled = keyboardSelection && !focus;
  const beds = useMemo(() => (editingMulch ? mulchAreaBeds(mulch.plan.areas) : areaBeds(plan.areas)), [plan.areas, mulch.plan.areas, editingMulch]);
  const stage = useRef<Konva.Stage>(null);
  const panning = navigation?.panning ?? false;
  const camera = usePlanCamera(ref, stage, bed, beds, sizePx, navigation?.command, panning, !!navigation);
  const view = focalArea ? getAreaViewport(focalArea, sizePx, focusZoom) : camera.view;
  function canInteract() {
    return !focus && !panning && !camera.blocked.current && Date.now() >= camera.suppressClickUntil.current;
  }
  function select(id: string | null, activate = true) {
    if (!plantSelection?.areaId && canInteract()) onSelectArea(id, activate);
  }
  function bounds(id: string, value: BedBounds) {
    if (!camera.blocked.current && !panning) (editingMulch ? mulch.onBounds : onBounds)(id, value);
  }
  // A new array on each transient drag render resets BedDrawing's gesture preview.
  const visibleBeds = useMemo(() => focus ? beds.filter((area) => area.id === focus.id) : beds,[beds,focus?.id]);
  const shownPlan = !editingMulch && transient?.id === selectedId
    ? { ...plan, areas: resizePlantingAreas(plan, transient.id, transient, bed) ?? plan.areas } : plan;
  const shownMulch = editingMulch && transient?.id === activeId
    ? { ...mulch.plan, areas: resizeAreas(mulch.plan.areas, transient.id, transient, bed) ?? mulch.plan.areas } : mulch.plan;
  const surfaceArea = focus?.kind==='mulch' ? shownMulch.areas.find((area)=>area.id===focus.id) : shownPlan.areas.find((area)=>area.id===focus?.id);
  const cropColors = useGardenCropColors([{...bed,areaPlan:undefined,plantingPlan:shownPlan}]);
  const preview = previewPlanting({ ...shownPlan, advice: [] }, bed, cropColors);
  const selectedIndex = shownPlan.areas.findIndex((area) => area.id === selectedId);
  const selected = shownPlan.areas[selectedIndex];
  const measurements = selected ? getEditorAreaMeasurements(shownPlan, selected, bed) : [];
  function tapCanvas(event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    if (plantSelection?.areaId) {
      const pointer = event.target.getStage()?.getPointerPosition();
      if (!view || !pointer || !canInteract()) return;
      const id = plantAtPointer(preview.points, selectedIndex, pointer, view);
      if (id) plantSelection.onToggle(id);
    } else if (event.target === event.target.getStage()) select(null);
  }
  function resizePreview(next: Bed) {
    if (editingMulch) {
      const areas = resizeAreas(mulch.plan.areas, next.id, next, bed);
      return areas && mulchAreaBeds(areas);
    }
    const areas = resizePlantingAreas(plan, next.id, next, bed);
    return areas && areaBeds(areas);
  }
  return <section className="flex h-full min-h-0 w-full flex-col overflow-hidden">
    {editingMulch ? <MulchCanvasInfo area={shownMulch.areas.find((area) => area.id === activeId)} preview={mulch.preview} /> : <AreaCanvasInfo area={selected} index={selectedIndex} measurements={measurements} />}
    <div ref={ref} id={keyboardEnabled ? canvasId : undefined} role={keyboardEnabled ? 'region' : 'img'} tabIndex={keyboardEnabled ? 0 : undefined}
      aria-label={`${t('editor.canvasPlanting', { name: bed.name, width: bed.widthCm, length: bed.lengthCm, plants: preview.points.length })}${keyboardEnabled ? ` ${t('editor.canvasAreaKeys')}` : ''}`}
      onKeyDown={keyboardEnabled && !panning && !plantSelection?.areaId ? event => handleAreaCanvasKey(event, visibleBeds, activeId, onSelectArea) : undefined}
      className={`min-h-0 flex-1 overflow-hidden bg-stone-100 dark:bg-stone-950 ${keyboardEnabled ? 'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600' : ''} ${panning ? 'cursor-grab' : ''}`}>
    {view && <Stage ref={stage} width={sizePx.width} height={sizePx.height} className="touch-none select-none"
      onClick={tapCanvas}
      onTap={tapCanvas}>
      <Layer x={view.xPx} y={view.yPx} rotation={view.rotationDeg} scaleX={view.pixelsPerCm} scaleY={view.pixelsPerCm}>
        <Rect width={bed.widthCm} height={bed.lengthCm} fill={colors.soil} stroke={colors.bedBorder} strokeWidth={1 / view.pixelsPerCm} listening={false} />
        <BedDrawing beds={visibleBeds} garden={bed} pixelsPerCm={view.pixelsPerCm} dark={dark} viewRotationDeg={view.rotationDeg}
          readOnly={readOnly || panning || camera.gesturing} obstacles={beds} resizeObstacles={[]}
          showLabels={false} showDistanceGuides={editingMulch} canResize={(next) => !!resizePreview(next)} resizePreview={resizePreview}
          selectedBedId={activeId} onSelectBed={select} onPreviewBed={setTransient}
          onOpenBed={plantSelection ? undefined : id => { if (canInteract()) { select(id); onOpenArea?.({ kind: editingMulch ? 'mulch' : 'planting', id }); } }}
          surfaceOverlay={<><MulchMarks plan={shownMulch} points={preview.points} bed={bed} pixelsPerCm={view.pixelsPerCm} preview={editingMulch ? mulch.preview : null} bounds={surfaceArea} />
            <GardenGrid widthCm={bed.widthCm} lengthCm={bed.lengthCm} pixelsPerCm={view.pixelsPerCm} dark={dark} surface="bed" /></>}
          contentOverlay={<><BedAreaBoundaryMarks bed={{...bed,areaPlan:undefined,plantingPlan:shownPlan,mulchPlan:shownMulch}} pixelsPerCm={view.pixelsPerCm} dark={dark} />
            <PlantingMarks dark={dark} points={preview.points} rowGuides={preview.rowGuides} pixelsPerCm={view.pixelsPerCm} showRows
                selection={plantSelection?.areaId ? { areaIndex: selectedIndex, positions: plantSelection.positions } : undefined} />
            {!editingMulch && <AreaRowDistanceGuides measurements={measurements} bed={bed} pixelsPerCm={view.pixelsPerCm} dark={dark} viewRotationDeg={view.rotationDeg} />}</>}
          onMoveBed={(id, position) => { const area = beds.find((item) => item.id === id); if (area) bounds(id, { ...area, ...position }); }}
          onResizeBed={bounds} />
      </Layer>
    </Stage>}
    </div>
  </section>;
}
