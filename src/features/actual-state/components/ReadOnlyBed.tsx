import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { emptyAreaPlan, rowAreas } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import type { NoteTarget, OpenItemNotes } from '@/domain/notes/noteModel';
import type { SavePlantOutcome } from '@/domain/records/plantOutcomes';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useBedCamera } from '@/features/actual-state/hooks/useBedCamera';
import { useOutcomeMode } from '@/features/actual-state/hooks/useOutcomeMode';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';

import { OutcomeDialogs } from './OutcomeDialogs';
import { OutcomePlantTools } from './OutcomePlantTools';
import { RecordedAreaAside } from './RecordedAreaAside';
import { RecordedAreaDetails } from './RecordedAreaDetails';
import { RecordedBedCanvas } from './RecordedBedCanvas';
import { RecordedBedPanel } from './RecordedBedPanel';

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

type Props = {
  bed: Bed;
  transplant?: SeedbedEvent;
  areaId?: string;
  inspector?: BedWorkspaceInspector;
  onPlantOutcome?: SavePlantOutcome;
  outcomeDisabled?: boolean;
  layoutKey?: string;
  onReloadPlants?: () => void;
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
}: Props) {
  const { t } = useI18n();
  const plantToolsId = useScopedId('bed-plant-selection');
  const display = useCatalogueText();
  const camera = useBedCamera();
  const [selected, setSelected] = useState<string | null>(() =>
    areaId && bed.areaPlan?.areas.some((area) => area.id === areaId) ? areaId : null,
  );
  const [detailsOpen, setDetailsOpen] = useState(false);
  const plan = useMemo(() => bed.areaPlan ?? emptyAreaPlan(), [bed.areaPlan]);
  const rows = useMemo(() => rowAreas(bed.areaPlan), [bed]);
  const preview = useMemo(
    () => (bed.areaPlan && rows.length ? previewPlanting(bed.areaPlan, bed) : undefined),
    [rows, bed],
  );
  const outcome = useOutcomeMode({
    bed,
    layoutKey,
    enabled: !!onPlantOutcome,
    onArea: (id) => {
      setSelected(id ?? null);
      if (id) camera.move('focus', id);
    },
  });
  const areas = plan.areas;
  const area = areas.find((item) => item.id === selected);
  const index = rows.findIndex((item) => item.id === area?.id);
  const { mode } = outcome;

  function startPlantSelection() {
    if (!mode) camera.setPanning(false);
    outcome.toggle(selected && preview?.counts[index]?.plants ? selected : undefined);
  }

  function selectArea(id: string | null, { activate = true }: { activate?: boolean } = {}) {
    if (inspector?.reviewing) return;
    if (mode) {
      if (!activate) setSelected(id);
      else if (id && preview?.counts[rows.findIndex((item) => item.id === id)]?.plants) outcome.changeArea(id);
      return;
    }
    setSelected(id);
    const current = areas.find((item) => item.id === id);
    inspector?.onAreaSelection?.(current ? areaNoteTarget(bed, current, { t, display }) : undefined);
    if (!activate) return;
    if (inspector) inspector.onSelectArea(id);
    else if (id !== null) setDetailsOpen(true);
  }

  const details = area && (
    <>
      <RecordedAreaDetails
        area={area}
        counts={area.kind === 'rows' ? preview?.counts[index] : undefined}
        transplants={areaTransplants(transplant, bed.id, area.id)}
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
      disabled={outcomeDisabled || (!preview?.points.length && !mode)}
      onClick={startPlantSelection}
    />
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
        <RecordedBedCanvas
          bed={bed}
          plan={plan}
          selection={{ selectedId: selected, keyboard: !!inspector, onSelect: selectArea }}
          camera={camera}
          plantSelection={outcome.plantSelection}
          actions={sidebarActions}
        >
          {mode && (
            <OutcomePlantTools
              id={plantToolsId}
              picking={outcome.picking}
              disabled={outcomeDisabled}
              onAction={outcome.setKind}
              onChangeArea={() => outcome.changeArea()}
            />
          )}
        </RecordedBedCanvas>
        {outcome.savedOutcome && !mode && (
          <p role="status" className="px-3 py-1 text-sm">
            {t('plants.outcomeSaved')}
          </p>
        )}
      </div>
      <OutcomeDialogs
        bedId={bed.id}
        outcome={outcome}
        onPlantOutcome={onPlantOutcome}
        onReloadPlants={onReloadPlants}
      />
      {inspector ? (
        <RecordedBedPanel
          hidden={inspector.calendarOpen || mode}
          open={inspector.open}
          showingArea={showingArea}
          onClose={inspector.onHide}
          onNotes={
            showingArea && inspector.onAreaNotes
              ? () => inspector.onAreaNotes?.(areaNoteTarget(bed, area, { t, display }))
              : undefined
          }
          notesDisabled={inspector.notesDisabled}
        >
          {showingArea ? details : inspector.summary}
        </RecordedBedPanel>
      ) : (
        <RecordedAreaAside
          areas={areas}
          selectedId={area?.id}
          open={detailsOpen}
          onToggle={() => setDetailsOpen(!detailsOpen)}
          onSelect={(id) => selectArea(id)}
        >
          {details}
        </RecordedAreaAside>
      )}
    </div>
  );
}

// The note target of an area, labelled with its bed and its own name.
function areaNoteTarget(
  bed: Bed,
  area: PlanArea,
  { t, display }: { t: Translator; display: CatalogueText },
): NoteTarget {
  const name = area.kind === 'unplanted' && area.name ? area.name : display.area(area, t);
  return { kind: 'area', id: area.id, bedId: bed.id, label: `${bed.name} › ${name}` };
}

// The plants a recorded transplant set in one area of this bed.
function areaTransplants(transplant: SeedbedEvent | undefined, bedId: string, areaId: string) {
  return transplant?.changes.filter((change) => change.area?.bedId === bedId && change.area.areaId === areaId);
}
