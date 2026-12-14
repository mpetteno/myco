import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { transplantArea, transplantSourceCounts } from '@/domain/activities/transplantPositions';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { emptyAreaPlan, rowAreas } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import type { NoteTarget, OpenItemNotes } from '@/domain/notes/noteModel';
import { dayKey } from '@/domain/records/gardenHistory';
import { outcomeLayout } from '@/domain/records/plantOutcomes';
import type { PlantOutcomeKind, SavePlantOutcome } from '@/domain/records/plantOutcomes';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { ComposterDetails } from '@/features/composters/ComposterDetails';
import { ComposterFill } from '@/features/composters/ComposterFill';
import { AreaPlanCanvas } from '@/features/layout-editor/area/AreaPlanCanvas';
import { BedInspectorPanel } from '@/features/layout-editor/bed/BedInspectorPanel';
import { CanvasControl, CanvasNavigation } from '@/features/layout-editor/camera/CanvasNavigation';
import type { CameraCommand } from '@/features/layout-editor/camera/planCamera';
import { GardenCanvas, gardenCanvasId } from '@/features/layout-editor/garden/GardenCanvas';
import { CropColorContext, useGardenCropColors } from '@/features/layout-editor/planting/CropColorContext';
import { TaskWorkPreview } from '@/features/planning/TaskWorkFields';
import { TransplantPositionPicker } from '@/features/planning/TransplantPositionPicker';
import { loadRecordedSeedbed } from '@/features/seedbed/recordedSeedbedRepository';
import { SeedbedEventDetails } from '@/features/seedbed/RecordedSeedbedView';
import { SeedbedPlanPreview } from '@/features/seedbed/SeedbedActivityFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { useScopedId } from '@/shared/ui/FieldScope';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

import { inspectionDocument, inspectionKey } from './gardenInspection';
import type { GardenInspection } from './gardenInspection';
import { outcomeActionLabels, PlantOutcomeForm } from './PlantOutcomeActions';
import type { OutcomeFields } from './PlantOutcomeActions';
import { PlantOutcomeDetails } from './PlantStatistics';
import { RecordedAreaDetails } from './RecordedAreaDetails';

export type BedTool = 'summary' | 'area';
type BedWorkspaceInspector = {
  summary: ReactNode;
  tool: BedTool;
  open?: boolean;
  calendarOpen: boolean;
  reviewing: boolean;
  onSelectArea: (id: string | null) => void;
  onAreaSelection?: (target?: NoteTarget) => void;
  onAreaNotes?: OpenItemNotes;
  notesDisabled?: boolean;
  sidebarActions?: ReactNode;
  areaStatistics?: (areaId: string) => ReactNode;
  onHide: () => void;
};

export function ReadOnlyBed({
  bed,
  transplant,
  areaId,
  inspector,
  onPlantOutcome,
  outcomeDisabled,
  layoutKey,
  onReloadPlants,
}: {
  bed: Bed;
  transplant?: SeedbedEvent;
  areaId?: string;
  inspector?: BedWorkspaceInspector;
  onPlantOutcome?: SavePlantOutcome;
  outcomeDisabled?: boolean;
  layoutKey?: string;
  onReloadPlants?: () => void;
}) {
  const { t } = useI18n();
  const plantToolsId = useScopedId('bed-plant-selection');
  const display = useCatalogueText();
  const plan = useMemo(() => bed.areaPlan ?? emptyAreaPlan(), [bed.areaPlan]);
  const areas = plan.areas;
  const [selected, setSelected] = useState<string | null>(() =>
    areaId && areas.some((area) => area.id === areaId) ? areaId : null,
  );
  const [panning, setPanning] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [command, setCommand] = useState<CameraCommand>();
  const area = areas.find((item) => item.id === selected);
  const rows = useMemo(() => rowAreas(bed.areaPlan), [bed]);
  const preview = useMemo(
    () => (bed.areaPlan && rows.length ? previewPlanting(bed.areaPlan, bed) : undefined),
    [rows, bed],
  );
  const index = rows.findIndex((item) => item.id === area?.id);
  const [selectingPlants, setSelectingPlants] = useState(false);
  const [plantArea, setPlantArea] = useState<string>();
  const [positions, setPositions] = useState<readonly string[]>([]);
  const [selectedCropKey, setSelectedCropKey] = useState('');
  const [positionList, setPositionList] = useState(false);
  const [kind, setKind] = useState<PlantOutcomeKind>();
  const [fields, setFields] = useState<OutcomeFields>(() => ({ date: dayKey(), notes: '', weights: {} }));
  const [savedOutcome, setSavedOutcome] = useState(false);
  const plantLayout = useMemo(() => (plantArea ? outcomeLayout(bed, plantArea) : undefined), [bed, plantArea]);
  const selectablePositions = useMemo(() => plantLayout?.points.map((point) => point.positionId) ?? [], [plantLayout]);
  const crops = useMemo(() => {
    const groups = new Map<string, { plant: PlantSnapshot; positions: string[] }>();
    for (const point of plantLayout?.points ?? []) {
      const key = plantSelectionKey(point.plant);
      const group = groups.get(key) ?? { plant: point.plant, positions: [] };
      group.positions.push(point.positionId);
      groups.set(key, group);
    }
    return groups;
  }, [plantLayout]);
  const selectedCrop = crops.get(selectedCropKey);
  const positionSet = useMemo(() => new Set(positions), [positions]);
  const mode = selectingPlants && !!onPlantOutcome;
  const hasPlants = !!preview?.points.length;

  useEffect(() => {
    setPositions([]);
    setPositionList(false);
    setKind(undefined);
  }, [layoutKey]);
  useEffect(() => {
    if (plantArea && !plantLayout?.points.length) setPlantArea(undefined);
  }, [plantArea, plantLayout]);

  function changePlantArea(id?: string) {
    setPlantArea(id);
    setSelected(id ?? null);
    setPositions([]);
    setSelectedCropKey('');
    if (id) moveCamera('focus', id);
  }

  function cancelPlantSelection() {
    setSelectingPlants(false);
    setPlantArea(undefined);
    setPositions([]);
    setPositionList(false);
    setKind(undefined);
    setFields({ date: dayKey(), notes: '', weights: {} });
  }

  function startPlantSelection() {
    if (mode) {
      cancelPlantSelection();
      return;
    }
    setSelectingPlants(true);
    setSavedOutcome(false);
    setFields({ date: dayKey(), notes: '', weights: {} });
    setPanning(false);
    changePlantArea(selected && preview?.counts[index]?.plants ? selected : undefined);
  }

  const plantSelection = mode
    ? {
        areaId: plantArea,
        positions: positionSet,
        onToggle: (id: string) =>
          setPositions((previous) =>
            previous.includes(id) ? previous.filter((value) => value !== id) : [...previous, id],
          ),
      }
    : undefined;

  function areaNoteTarget(area: (typeof areas)[number]): NoteTarget {
    const name = area.kind === 'unplanted' && area.name ? area.name : display.area(area, t);
    return { kind: 'area', id: area.id, bedId: bed.id, label: `${bed.name} › ${name}` };
  }

  function selectArea(id: string | null, { activate = true }: { activate?: boolean } = {}) {
    if (inspector?.reviewing) return;
    if (mode) {
      if (!activate) setSelected(id);
      else if (id && preview?.counts[rows.findIndex((item) => item.id === id)]?.plants) changePlantArea(id);
      return;
    }
    setSelected(id);
    const current = areas.find((item) => item.id === id);
    inspector?.onAreaSelection?.(current ? areaNoteTarget(current) : undefined);
    if (!activate) return;
    if (inspector) inspector.onSelectArea(id);
    else if (id !== null) setDetailsOpen(true);
  }

  function moveCamera(action: CameraCommand['action'], targetId = selected ?? undefined) {
    setCommand((previous) => ({ action, targetId, revision: (previous?.revision ?? 0) + 1 }));
  }

  const details = area && (
    <>
      <RecordedAreaDetails
        area={area}
        counts={area.kind === 'rows' ? preview?.counts[index] : undefined}
        transplants={transplant?.changes.filter(
          (change) => change.area?.bedId === bed.id && change.area.areaId === area.id,
        )}
      />
      {inspector?.areaStatistics?.(area.id)}
    </>
  );
  const showingArea = inspector?.tool === 'area' && !!area;
  const selectPlants = onPlantOutcome && (
    <CanvasControl
      icon="select-plants"
      label={t('plants.selectPlants')}
      pressed={mode}
      aria-expanded={mode}
      aria-controls={mode ? plantToolsId : undefined}
      disabled={outcomeDisabled || (!hasPlants && !mode)}
      onClick={startPlantSelection}
    />
  );
  const plantTools = mode && (
    <aside
      id={plantToolsId}
      aria-label={t('plants.selectPlants')}
      data-canvas-side="right"
      className="min-h-0 w-28 shrink-0 space-y-2 overflow-y-auto overscroll-contain border-l border-stone-200 bg-white p-1 sm:w-64 dark:border-stone-800 dark:bg-stone-900"
    >
      <p role="status" className="px-1 text-sm">
        {!plantArea
          ? t('plants.chooseArea')
          : positions.length
            ? t('timeline.selectedPositionCount', { count: positions.length })
            : t('plants.selectOnMap')}
      </p>
      {plantLayout && (
        <div className="grid gap-1">
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={outcomeDisabled || selectablePositions.every((id) => positionSet.has(id))}
            onClick={() => setPositions(selectablePositions)}
          >
            {t('plants.selectAll')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={outcomeDisabled || !positions.length}
            onClick={() => setPositions([])}
          >
            {t('timeline.clearPositions')}
          </Button>
          {crops.size > 1 && (
            <>
              <SelectField
                id="bed-selection-crop"
                label={t('editor.crop')}
                value={selectedCrop ? selectedCropKey : ''}
                disabled={outcomeDisabled}
                onChange={(event) => setSelectedCropKey(event.target.value)}
              >
                <option value="">{t('editor.chooseCrop')}</option>
                {[...crops].map(([key, { plant }]) => (
                  <option key={key} value={key}>
                    {display.plant(plant)}
                  </option>
                ))}
              </SelectField>
              <Button
                type="button"
                variant="secondary"
                className="px-2!"
                disabled={outcomeDisabled || !selectedCrop || selectedCrop.positions.every((id) => positionSet.has(id))}
                onClick={() =>
                  selectedCrop && setPositions((previous) => [...new Set([...previous, ...selectedCrop.positions])])
                }
              >
                {t('plants.selectCrop')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="px-2!"
                disabled={outcomeDisabled || !selectedCrop?.positions.some((id) => positionSet.has(id))}
                onClick={() => {
                  if (!selectedCrop) return;
                  const cropPositions = new Set(selectedCrop.positions);
                  setPositions((previous) => previous.filter((id) => !cropPositions.has(id)));
                }}
              >
                {t('plants.deselectCrop')}
              </Button>
            </>
          )}
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={outcomeDisabled}
            onClick={() => setPositionList(true)}
          >
            {t('plants.selectByRow')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="px-2!"
            disabled={outcomeDisabled}
            onClick={() => changePlantArea()}
          >
            {t('plants.changeArea')}
          </Button>
        </div>
      )}
      {!!plantArea && (
        <div className="grid gap-1 border-t border-stone-200 pt-2 dark:border-stone-800">
          {(Object.keys(outcomeActionLabels) as readonly PlantOutcomeKind[]).map((action) => (
            <Button
              key={action}
              type="button"
              variant="secondary"
              className="px-2!"
              disabled={outcomeDisabled || !positions.length}
              onClick={() => setKind(action)}
            >
              {t(outcomeActionLabels[action])}
            </Button>
          ))}
        </div>
      )}
    </aside>
  );
  const sidebarActions = (selectPlants || (!mode && inspector?.sidebarActions)) && (
    <>
      {selectPlants}
      {!mode && inspector?.sidebarActions}
    </>
  );
  return (
    <div
      inert={inspector?.reviewing}
      className={`flex min-h-0 min-w-0 flex-1 flex-col ${inspector ? 'relative lg:flex-row' : ''}`}
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1">
          <CanvasNavigation
            scope="Bed"
            disabled={false}
            selected={!!selected}
            panning={panning}
            onPan={() => setPanning(!panning)}
            onCamera={moveCamera}
            actions={sidebarActions}
          />
          <div className="min-w-0 flex-1">
            <AreaPlanCanvas
              bed={bed}
              plan={plan}
              readOnly
              keyboardSelection={!!inspector}
              selectedId={selected}
              onSelect={selectArea}
              onBounds={() => {}}
              onOpenArea={(area) => moveCamera('focus', area.id)}
              cameraCommand={command}
              panning={panning}
              plantSelection={plantSelection}
            />
          </div>
          {plantTools}
        </div>
        {savedOutcome && !mode && (
          <p role="status" className="px-3 py-1 text-sm">
            {t('plants.outcomeSaved')}
          </p>
        )}
      </div>
      {mode && positionList && plantLayout && (
        <Sheet title={t('plants.selectByRow')} onClose={() => setPositionList(false)} phoneFull>
          <TransplantPositionPicker
            layout={plantLayout}
            selected={positions}
            selectable={selectablePositions}
            onChange={setPositions}
            heading={t('plants.selectPositions')}
          />
        </Sheet>
      )}
      {mode && kind && plantLayout && onPlantOutcome && (
        <PlantOutcomeForm
          kind={kind}
          layout={plantLayout}
          positions={positionSet}
          fields={fields}
          onFields={setFields}
          onClose={() => setKind(undefined)}
          onReload={() => {
            setKind(undefined);
            setPositions([]);
            onReloadPlants?.();
          }}
          onSave={async (outcome) => {
            await onPlantOutcome(bed.id, outcome);
            cancelPlantSelection();
            setSavedOutcome(true);
          }}
        />
      )}
      {inspector ? (
        <div
          hidden={inspector.calendarOpen || mode}
          inert={inspector.calendarOpen || mode}
          className={inspector.calendarOpen || mode ? 'hidden' : 'contents'}
        >
          <BedInspectorPanel
            title={t(showingArea ? 'workspace.areaDetails' : 'editor.bedSummary')}
            open={inspector.calendarOpen || mode ? false : inspector.open}
            phoneFull
            onClose={inspector.onHide}
            focusTarget={showingArea ? 'bed-area-canvas' : 'bed-tool-recap'}
          >
            {showingArea && inspector.onAreaNotes && (
              <Button
                type="button"
                variant="secondary"
                disabled={inspector.notesDisabled}
                onClick={() => inspector.onAreaNotes?.(areaNoteTarget(area))}
              >
                {t('notes.title')}
              </Button>
            )}
            {showingArea ? details : inspector.summary}
          </BedInspectorPanel>
        </div>
      ) : (
        <aside
          aria-label={t('workspace.areaDetails')}
          className="flex max-h-[45%] min-h-0 shrink-0 flex-col border-t border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900"
        >
          <button
            type="button"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen(!detailsOpen)}
            className="min-h-11 shrink-0 cursor-pointer px-3 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-green-600"
          >
            {t('workspace.areaDetails')}
          </button>
          {detailsOpen && (
            <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-3">
              {areas.length > 0 ? (
                <SelectField
                  id="recorded-bed-area"
                  label={t('workspace.area')}
                  value={area?.id ?? ''}
                  onChange={(event) => selectArea(event.target.value || null)}
                >
                  <option value="">{t('editor.selectArea')}</option>
                  {areas.map((item, index) => (
                    <option key={item.id} value={item.id}>
                      {t('editor.areaNumber', { number: index + 1 })} ·{' '}
                      {item.kind === 'unplanted' && item.name ? item.name : display.area(item, t)}
                    </option>
                  ))}
                </SelectField>
              ) : (
                <p className="text-sm">{t('editor.noAreas')}</p>
              )}
              {details}
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

function PreviewGarden({ document, day, gardenId }: { document: GardenDocument; day: string; gardenId?: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [command, setCommand] = useState<CameraCommand>();
  const composter = document.composters?.find((bin) => bin.id === selected);
  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1">
        <CanvasNavigation
          scope="Garden"
          disabled={false}
          selected={!!selected}
          panning={panning}
          onPan={() => setPanning(!panning)}
          composterSelected={!!composter}
          onCamera={(action) =>
            setCommand((previous) => ({
              action,
              targetId: selected ?? undefined,
              revision: (previous?.revision ?? 0) + 1,
            }))
          }
        />
        <div className="min-w-0 flex-1">
          <GardenCanvas
            dimensions={document.dimensions}
            beds={document.beds}
            composters={document.composters}
            readOnly
            selectedId={selected}
            onSelect={setSelected}
            onEditBed={() => {}}
            onMoveBed={() => {}}
            onResizeBed={() => {}}
            onSetup={() => {}}
            cameraCommand={command}
            panning={panning}
          />
        </div>
      </div>
      {composter && (
        <EditorSidebar
          open
          phoneFull
          id="preview-composter"
          title={composter.name}
          focusTarget={gardenCanvasId}
          onClose={() => setSelected(null)}
        >
          <ComposterDetails bin={composter} beds={document.beds} />
          {gardenId && (
            <ComposterFill key={`${composter.id}:${day}`} gardenId={gardenId} binId={composter.id} day={day} />
          )}
        </EditorSidebar>
      )}
    </div>
  );
}

export function TimelinePreview({
  inspection,
  bedId,
  seedbedEvents,
}: {
  inspection: GardenInspection;
  bedId?: string;
  seedbedEvents?: readonly SeedbedEvent[];
}) {
  const { t } = useI18n();
  const document = inspectionDocument(inspection);
  const colors = useGardenCropColors(document?.beds ?? []);
  const activity = inspection.kind === 'empty' ? undefined : inspection.task;
  const outcome = inspection.kind === 'recorded' ? inspection.event.plantOutcome : undefined;
  const scopedBedId =
    bedId ??
    (activity?.areaId
      ? activity.bedId
      : outcome && inspection.kind === 'recorded'
        ? inspection.event.bedId
        : undefined);
  const bed = document?.beds.find((item) => item.id === scopedBedId);
  const title =
    inspection.kind === 'recorded'
      ? inspection.event.title
      : inspection.kind !== 'empty'
        ? inspection.task.title
        : undefined;
  const sowing =
    inspection.kind === 'planned' && inspection.task.activityType === 'seedbed_sowing' ? inspection.task : undefined;
  const transplant =
    inspection.kind === 'recorded'
      ? seedbedEvents?.find((event) => event.layoutEventId === inspection.event.id)
      : undefined;
  const transplantPlan = inspection.kind === 'planned' ? inspection.task.transplantBatch : undefined;
  const positionLayout = useMemo(
    () => (transplantPlan && document && activity ? transplantArea(document, activity) : undefined),
    [transplantPlan, document, activity],
  );
  return (
    <section aria-label={t('workspace.preview')} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <p
        className="shrink-0 truncate border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950"
        title={title}
      >
        {t('workspace.preview')} · {outcome && inspection.kind === 'recorded' ? inspection.event.date : inspection.date}
        {title && ` · ${title}`}
      </p>
      {outcome && (
        <div className="shrink-0 p-2">
          <PlantOutcomeDetails
            outcome={outcome}
            notes={inspection.kind === 'recorded' ? inspection.event.notes : undefined}
          />
        </div>
      )}
      <CropColorContext value={colors}>
        {positionLayout && transplantPlan && (
          <div className="min-h-0 overflow-y-auto p-4">
            <p className="mb-2 text-sm">
              {t('timeline.transplantSourceSplit', transplantSourceCounts(transplantPlan))}
            </p>
            <TransplantPositionPicker layout={positionLayout} selected={transplantPlan.positions} />
          </div>
        )}
        {inspection.kind === 'recorded' && activity?.completedTransplantPositions && (
          <div className="shrink-0 px-3 py-2 text-sm">
            <p>{t('timeline.actualPositionCount', { count: activity.completedTransplantPositions.length })}</p>
            {activity.transplantBatch && (
              <p>
                {t(
                  'timeline.transplantSourceSplit',
                  transplantSourceCounts(
                    activity.transplantBatch,
                    activity.completedTransplantPositions.length,
                    activity.completedTransplantSeedbedCount,
                  ),
                )}
              </p>
            )}
          </div>
        )}
        {bed && !positionLayout && (
          <ReadOnlyBed
            key={`${inspectionKey(inspection)}:${bed.id}`}
            bed={bed}
            transplant={transplant}
            areaId={activity?.areaId ?? outcome?.areaId}
          />
        )}
        {document && !scopedBedId && (
          <PreviewGarden
            key={inspectionKey(inspection)}
            document={document}
            day={inspection.date}
            gardenId={inspection.kind === 'recorded' ? inspection.event.gardenId : undefined}
          />
        )}
        {sowing && (
          <div className="min-h-0 overflow-y-auto p-4">
            <SeedbedPlanPreview lines={sowing.seedbedPlan ?? []} type="seedbed_sowing" />
          </div>
        )}
        {inspection.kind === 'seedbed' && (
          <SeedbedRecordPreview
            key={inspectionKey(inspection)}
            gardenId={inspection.task.gardenId}
            taskId={inspection.task.id}
            events={seedbedEvents}
          />
        )}
        {inspection.kind === 'work' && <CompletedWork task={inspection.task} date={inspection.date} />}
        {!sowing &&
          inspection.kind !== 'seedbed' &&
          inspection.kind !== 'work' &&
          (!document || (scopedBedId && !bed)) && (
            <p className="p-4 text-center text-sm">
              {t(
                !document
                  ? inspection.kind === 'planned'
                    ? 'workspace.planSourceMissing'
                    : 'workspace.noState'
                  : 'editor.missingBedHistory',
              )}
            </p>
          )}
      </CropColorContext>
    </section>
  );
}

function SeedbedRecordPreview({
  gardenId,
  taskId,
  events,
}: {
  gardenId: string;
  taskId: string;
  events?: readonly SeedbedEvent[];
}) {
  const { t } = useI18n();
  const [loaded, setLoaded] = useState<readonly SeedbedEvent[] | null>();
  const event = (events ?? loaded)?.find((item) => item.taskId === taskId);
  useEffect(() => {
    if (events) return;
    let active = true;
    void loadRecordedSeedbed(gardenId).then(
      (value) => {
        if (active) setLoaded(value);
      },
      () => {
        if (active) setLoaded(null);
      },
    );
    return () => {
      active = false;
    };
  }, [gardenId, events]);
  return (
    <div className="min-h-0 overflow-y-auto p-4">
      {event ? (
        <SeedbedEventDetails event={event} />
      ) : (
        <p role="status">
          {t(events || loaded !== undefined ? 'seedbed.recordedLoadFailed' : 'workspace.readingVersion')}
        </p>
      )}
    </div>
  );
}

export function CompletedWork({
  task,
  date,
}: {
  task: Extract<GardenInspection, { kind: 'work' }>['task'];
  date: string;
}) {
  const { t } = useI18n();
  return (
    <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      <h2 className="font-semibold">{task.title}</h2>
      <p className="text-sm">
        {t('timeline.recorded', { date })} · {task.bedName ?? t('timeline.whole')}
        {task.areaNumber && ` · ${t('editor.areaNumber', { number: task.areaNumber })}`}
      </p>
      {task.completedNotes && <p className="text-sm break-words whitespace-pre-wrap">{task.completedNotes}</p>}
      <TaskWorkPreview work={task} />
    </section>
  );
}
