import type Konva from 'konva';
import { useRef } from 'react';

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import type { AreaPlan, PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { RectCm } from '@/domain/layout/geometry';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import { useCanvasCamera } from '@/features/canvas/hooks/useCanvasCamera';
import type { CameraHandle } from '@/features/canvas/utils/cameraHandle';
import type { CanvasCamera, CanvasPoint } from '@/features/canvas/utils/canvasCamera';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useAreaCanvasPlan } from '@/features/layout-editor/area/hooks/useAreaCanvasPlan';
import { selectAreaByKey } from '@/features/layout-editor/area/utils/areaCanvasKeyboard';
import { NAMES_PADDING_PX } from '@/features/layout-editor/area/utils/areaNamePlaces';
import { BedDrawing } from '@/features/layout-editor/drawing/components/BedDrawing';
import type {
  BedAids,
  BedEdits,
  BedObstacles,
  BedOverlays,
  BedDrawingContext,
  BedSelection,
} from '@/features/layout-editor/drawing/types/bedDrawing';
import { AreaMeasurementGuides } from '@/features/layout-editor/planting/components/AreaMeasurementGuides';
import { BedAreaBoundaryMarks } from '@/features/layout-editor/planting/components/BedAreaBoundaryMarks';
import { PlantingMarks } from '@/features/layout-editor/planting/components/PlantingMarks';
import { TurnMarks } from '@/features/layout-editor/planting/components/TurnMarks';
import { plantTap } from '@/features/layout-editor/planting/utils/plantSelection';
import type { PlantCanvasSelection } from '@/features/layout-editor/planting/utils/plantSelection';
import { useElementSize } from '@/shared/hooks/useElementSize';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useDarkMode } from '@/shared/theme/useTheme';
import { useScopedId } from '@/shared/ui/FieldScope';
import { formatSides } from '@/shared/units/length';

import { AreaCanvasHeader } from './AreaCanvasHeader';
import { AreaCanvasStage } from './AreaCanvasStage';
import { AreaGround } from './AreaGround';
import { AreaSelectionStatus } from './AreaSelectionStatus';
import { BedAreaNames } from './BedAreaNames';
import { ChosenAreaMarks } from './ChosenAreaMarks';

/** An area opened from the drawing, and whether its planting or its mulch is meant. */
export type AreaFocus = { kind: 'planting' | 'mulch'; id: string };

/** Which area is selected, and who hears a new selection. */
export type AreaCanvasSelection = {
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null, options?: { openDetails?: boolean }) => void;
  /** A click with Shift, Ctrl or Cmd held: chooses this area too. */
  readonly onSelectAlso?: (id: string) => void;
  /** The areas chosen together, while a tap chooses one more or leaves it out: nothing is moved or resized then. */
  readonly chosenIds?: readonly string[];
  /** What they are chosen for, written over the drawing. */
  readonly chosenTitle?: string;
  /** What is written under it when something other than areas is chosen: how many empty places are. */
  readonly chosenText?: string;
  /** Whether the drawing says in which turn each plant goes, in every area, while they are chosen. */
  readonly showTurns?: boolean;
  /** Arrow keys move between areas even when the drawing is read-only. */
  readonly keyboard?: boolean;
  /** Whether Enter opens the selected area's fields, which the drawing's help then says; it does unless this is false. */
  readonly enterOpens?: boolean;
};

/** What the drawing reports: a moved or resized area, and an area opened with a double tap. A read-only drawing needs neither. */
export type AreaCanvasHandlers = {
  readonly onBounds?: (id: string, bounds: RectCm) => void;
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
  /**
   * The drawing is of the recorded garden: the turns of the selected area are numbered on every place
   * of its layout, as a later turn is not in the ground yet.
   */
  readonly recorded?: boolean;
  readonly resizing?: boolean;
  /** The areas whose plants stay where they are while areas are resized. */
  readonly lockedPlants?: ReadonlySet<string>;
};

type Props = {
  bed: Bed;
  plan: AreaPlan;
  selection: AreaCanvasSelection;
  handlers?: AreaCanvasHandlers;
  camera?: AreaCanvasCamera;
  mode?: AreaCanvasMode;
  plantSelection?: PlantCanvasSelection;
  /** The plan's preview, when the screen already has it: worked out again only while an area is moved or resized. */
  preview?: PlanPreview;
};

type RowMarks = {
  row: PatternRowArea;
  points: PlanPreview['points'];
  guides: readonly AreaMeasurement[];
  bed: Bed;
  camera: CanvasCamera;
  dark: boolean;
};

/** A bed's areas drawn on the canvas, with their plants, mulch and guides: edited, or read-only. */
export function AreaPlanCanvas({
  bed,
  plan,
  selection,
  handlers,
  camera: cameraInput,
  mode,
  plantSelection,
  preview: planPreview,
}: Props) {
  const { selectedId, onSelect, onSelectAlso, chosenIds } = selection;
  const { keyboard: arrowsSelect = false, enterOpens = true } = selection;
  const { onBounds, onOpenArea } = handlers ?? {};
  const { handle, panning = false } = cameraInput ?? {};
  const { readOnly = false, recorded = false, resizing = false, lockedPlants } = mode ?? {};
  const { t, locale } = useI18n();
  const canvasId = useScopedId('bed-area-canvas');
  const display = useCatalogueText();
  const { ref, sizePx } = useElementSize(),
    dark = useDarkMode();
  const stage = useRef<Konva.Stage>(null);
  const { camera, gesturing, canInteract, canCommit } = useCanvasCamera(
    { element: ref, stage },
    { dimensions: bed, targets: plan.areas, size: sizePx, paddingPx: NAMES_PADDING_PX },
    { handle, panning },
  );
  const { previewArea, shown, resized, preview, cropColor, selected, areaIndex, selectedRow, measurements } =
    useAreaCanvasPlan({ plan, bed, selectedId, preview: planPreview, lockedPlants }, gesturing);
  const areaRectangles = rectangles(plan, t, display);
  const keyboardEnabled = !readOnly || arrowsSelect;
  const keysSelect = keyboardEnabled && !panning;
  const select = (id: string | null, openDetails = true) => {
    if (canInteract()) onSelect(id, { openDetails });
  };
  const commit = (id: string, bounds: RectCm) => {
    if (canCommit() && !readOnly) onBounds?.(id, bounds);
  };
  function tapCanvas(event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) {
    if (plantSelection) {
      const pointer = pointerOf(event);
      if (!camera || !pointer || !canInteract()) return;
      const { empty } = plantSelection;
      const { plant, areaId } = plantTap({ points: empty ?? preview.points, areas: plan.areas }, pointer, camera);
      if (plant) plantSelection.onToggle(plant);
      else if (areaId && !empty) onSelect(areaId);
    } else if (event.target === event.target.getStage() && !chosenIds) select(null);
  }
  const drawnSelection = {
    selectedId,
    chosenIds,
    onSelect: select,
    onSelectAlso: onSelectAlso && ((id: string) => canInteract() && onSelectAlso(id)),
    onPreview: previewArea,
    onOpen: plantSelection
      ? undefined
      : (id: string) => {
          select(id);
          onOpenArea?.({ kind: 'planting', id });
        },
  } satisfies BedSelection;
  const drawnBed = { ...bed, areaPlan: shown };
  const drawing = camera && {
    context: drawingContext(bed, camera, dark),
    edits: {
      readOnly: readOnly || panning || gesturing || !!chosenIds,
      resizeEnabled: resizing,
      canResize: (next: Bed) => !!resizePlanAreas(plan, next, bed, lockedPlants),
      resized: resized && rectangles({ ...plan, areas: resized }, t, display),
      onMove: (id: string, position: { xCm: number; yCm: number }) => {
        const area = areaRectangles.find((item) => item.id === id);
        if (area) commit(id, { ...area, ...position });
      },
      onResize: commit,
    } satisfies BedEdits,
    obstacles: { move: areaRectangles, resize: [] } satisfies BedObstacles,
    aids: { showLabels: false, showDistanceGuides: !selectedRow } satisfies BedAids,
    // While plants are picked, the tap on the whole drawing says which plant or area is meant.
    selection: plantSelection ? { ...drawnSelection, onSelect: () => {} } : drawnSelection,
    overlays: {
      surface: (
        <AreaGround bed={bed} plan={shown} points={preview.points} pixelsPerCm={camera.pixelsPerCm} dark={dark} />
      ),
      content: (
        <>
          <BedAreaBoundaryMarks bed={drawnBed} pixelsPerCm={camera.pixelsPerCm} dark={dark} />
          <PlantingMarks
            dark={dark}
            plants={preview}
            pixelsPerCm={camera.pixelsPerCm}
            cropColor={cropColor}
            showRows
            picked={plantSelection?.picked}
          />
          <ChosenAreaMarks areas={shown.areas} chosen={selection} points={preview.points} camera={camera} dark={dark} />
          <BedAreaNames
            areas={shown.areas}
            bed={bed}
            camera={camera}
            size={sizePx}
            dark={dark}
            selection={drawnSelection}
          />
          {selectedRow && !plantSelection && (
            <SelectedRowMarks
              row={selectedRow}
              points={recorded ? previewPlan(shown, bed, { planned: true }).points : preview.points}
              guides={measurements}
              bed={bed}
              camera={camera}
              dark={dark}
            />
          )}
        </>
      ),
    } satisfies BedOverlays,
  };
  return (
    <section className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      <AreaCanvasHeader
        row={selectedRow}
        index={areaIndex}
        measurements={measurements}
        selected={selected}
        chosen={selection}
      />
      <AreaSelectionStatus areas={plan.areas} selectedId={selectedId} totals={preview.areas} />
      <div
        ref={ref}
        data-editor-drawing
        id={keyboardEnabled ? canvasId : undefined}
        role={keyboardEnabled ? 'region' : 'img'}
        tabIndex={keyboardEnabled ? 0 : undefined}
        aria-label={`${t('editor.canvasArea', { name: bed.name, ...formatSides(bed, locale), areas: plan.areas.length, plants: preview.points.length })}${keysSelect && !chosenIds ? ` ${t(enterOpens ? 'editor.canvasAreaKeys' : 'editor.canvasAreaKeysSelect')}` : ''}${keyboardEnabled ? ` ${t('editor.canvasViewKeys')}` : ''}`}
        onKeyDown={
          keysSelect
            ? (event) => selectAreaByKey(event, chosenIds ? [] : areaRectangles, selectedId, onSelect)
            : undefined
        }
        className={`min-h-0 flex-1 touch-none overflow-hidden bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green-600 dark:bg-stone-950 ${panCursor(panning, gesturing)}`}
      >
        {camera && drawing && (
          <AreaCanvasStage stage={stage} size={sizePx} camera={camera} bed={bed} dark={dark} onTap={tapCanvas}>
            <BedDrawing key={gesturing ? 'camera' : 'edit'} beds={areaRectangles} {...drawing} />
          </AreaCanvasStage>
        )}
      </div>
    </section>
  );
}

// What only the selected area shows of its plants: the turn each goes in, and the gaps between them. Not while
// plants are picked: they would cover them.
function SelectedRowMarks({ row, points, guides, bed, camera, dark }: RowMarks) {
  const { pixelsPerCm, rotationDeg } = camera;
  return (
    <>
      <TurnMarks area={row} points={points} camera={camera} dark={dark} />
      <AreaMeasurementGuides
        measurements={guides}
        bedSize={bed}
        pixelsPerCm={pixelsPerCm}
        dark={dark}
        cameraRotationDeg={rotationDeg}
      />
    </>
  );
}

// Where a tap was, in the drawing's own pixels.
function pointerOf({ target }: Konva.KonvaEventObject<MouseEvent | TouchEvent>): CanvasPoint | undefined {
  const pointer = target.getStage()?.getPointerPosition();
  return pointer ? { xPx: pointer.x, yPx: pointer.y } : undefined;
}

const rectangles = (plan: AreaPlan, t: Translator, display: CatalogueText): Bed[] =>
  plan.areas.map((area) => ({ ...area, name: display.area(area, t) }));

const drawingContext = (bed: Bed, camera: CanvasCamera, dark: boolean): BedDrawingContext => ({
  garden: bed,
  pixelsPerCm: camera.pixelsPerCm,
  dark,
  cameraRotationDeg: camera.rotationDeg,
});

// The pointer while panning: a closed hand during a drag, an open one otherwise.
function panCursor(panning: boolean, gesturing: boolean): string {
  if (!panning) return '';
  return gesturing ? 'cursor-grabbing' : 'cursor-grab';
}
