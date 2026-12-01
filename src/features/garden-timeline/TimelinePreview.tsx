import { useMemo, useState } from 'react';
import { SelectField } from '../../shared/ui/SelectField';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { savedRowPlan } from '../area-editor/areaPlan';
import type { PlanArea } from '../area-editor/areaPlan';
import { previewPlanting } from '../planting/plantingGeometry';
import { RecordedAreaDetails } from './RecordedAreaDetails';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { GardenCanvas } from '../garden/GardenCanvas';
import { AreaPlanCanvas } from '../area-editor/AreaPlanCanvas';
import { BedPlanCanvas } from '../planting/BedPlanCanvas';
import { CropColorContext, useGardenCropColors } from '../planting/CropColorContext';
import { CanvasNavigation, canvasButtonStyle } from '../plan-camera/CanvasNavigation';
import type { CameraCommand } from '../plan-camera/planCamera';
import type { GardenDocument } from '../gardens/gardenDocument';
import type { Bed } from '../beds/bed';
import { inspectionDocument, inspectionKey } from './gardenTimeline';
import type { GardenInspection } from './gardenTimeline';

function recordedAreas(bed: Bed, mulch: boolean): PlanArea[] {
  if (bed.areaPlan) return bed.areaPlan.areas;
  if (mulch) return (bed.mulchPlan?.areas ?? []).map(area => ({ ...area, kind: 'unplanted', purpose: 'crop', mulch: area.layers }));
  return (bed.plantingPlan?.areas ?? []).map(area => ({ ...area, kind: 'rows', purpose: 'crop', name: '',
    mulch: bed.mulchPlan?.areas.find(layer => layer.xCm === area.xCm && layer.yCm === area.yCm &&
      layer.widthCm === area.widthCm && layer.lengthCm === area.lengthCm)?.layers ?? [],
  }));
}

export function ReadOnlyBed({ bed, compact = false }: { bed: Bed; compact?: boolean }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [mulch, setMulch] = useState(() => !bed.areaPlan && !bed.plantingPlan?.areas.length && !!bed.mulchPlan?.areas.length);
  const [selected, setSelected] = useState<string | null>(() => recordedAreas(bed, mulch)[0]?.id ?? null);
  const [panning, setPanning] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [command, setCommand] = useState<CameraCommand>();
  const areas = useMemo(() => recordedAreas(bed, mulch), [bed, mulch]);
  const area = areas.find(item => item.id === selected);
  const rows = useMemo(() => savedRowPlan(bed), [bed]);
  const preview = useMemo(() => rows?.areas.length ? previewPlanting(rows, bed) : undefined, [rows, bed]);
  const index = rows?.areas.findIndex(item => item.id === area?.id) ?? -1;

  function moveCamera(action: CameraCommand['action'], targetId = selected ?? undefined) {
    setCommand(previous => ({ action, targetId, revision: (previous?.revision ?? 0) + 1 }));
  }

  return <div className={`flex min-h-0 min-w-0 flex-1 flex-col ${compact ? '' : 'lg:flex-row'}`}>
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="min-h-0 flex-1">
        {bed.areaPlan ? <AreaPlanCanvas bed={bed} plan={bed.areaPlan} readOnly selectedId={selected} onSelect={setSelected}
          onBounds={() => {}} onOpenArea={area => moveCamera('focus', area.id)} cameraCommand={command} panning={panning} />
          : <BedPlanCanvas bed={bed} plan={bed.plantingPlan ?? { version: 5, respectAreaSpacing: true, areas: [], advice: [] }}
            readOnly selectedId={mulch ? null : selected} onSelect={setSelected} onBounds={() => {}} editingMulch={mulch}
            onOpenArea={area => moveCamera('focus', area.id)} navigation={{ command, panning }}
            mulch={{ plan: bed.mulchPlan ?? { version: 1, areas: [] }, selectedId: mulch ? selected : null, preview: null, onSelect: setSelected, onBounds: () => {} }} />}
      </div>
      <CanvasNavigation scope="Bed" disabled={false} selected={!!selected} panning={panning} onPan={() => setPanning(!panning)}
        onCamera={moveCamera} actions={!bed.areaPlan && !!bed.mulchPlan?.areas.length && <button type="button" className={canvasButtonStyle}
          onClick={() => { setSelected(recordedAreas(bed, !mulch)[0]?.id ?? null); setMulch(!mulch); moveCamera('fit'); }}>
          {t(mulch ? 'editor.planting' : 'editor.mulchWord')}
        </button>} />
    </div>
    <aside aria-label={t('workspace.areaDetails')} className={`flex min-h-0 shrink-0 flex-col border-t border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900 ${compact ? 'max-h-[45%]' : 'max-h-[45%] lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96'}`}>
      {compact ? <button type="button" aria-expanded={detailsOpen} onClick={() => setDetailsOpen(!detailsOpen)}
        className="min-h-11 shrink-0 cursor-pointer px-3 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-green-600">
        {t('workspace.areaDetails')}
      </button> : <h2 className="border-b border-stone-200 px-3 py-2 text-sm font-semibold dark:border-stone-800">{t('workspace.areaDetails')}</h2>}
      {(!compact || detailsOpen) && <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-3">
        {areas.length > 0 ? <SelectField id="recorded-bed-area" label={t('workspace.area')} value={area?.id ?? ''}
          onChange={event => setSelected(event.target.value || null)}>
          <option value="">{t('editor.selectArea')}</option>
          {areas.map((item, index) => <option key={item.id} value={item.id}>
            {t('editor.areaNumber', { number: index + 1 })} · {item.kind === 'unplanted' && item.name ? item.name : display.area(item, t)}
          </option>)}
        </SelectField> : <p className="text-sm">{t('editor.noAreas')}</p>}
        {area && <RecordedAreaDetails area={area} counts={area.kind === 'rows' ? preview?.counts[index] : undefined} />}
      </div>}
    </aside>
  </div>;
}

function PreviewGarden({ document }: { document: GardenDocument }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [panning, setPanning] = useState(false);
  const [command, setCommand] = useState<CameraCommand>();
  return <>
    <div className="min-h-0 flex-1">
      <GardenCanvas dimensions={document.dimensions} beds={document.beds} readOnly selectedBedId={selected} onSelectBed={setSelected}
        onEditBed={() => {}} onMoveBed={() => {}} onResizeBed={() => {}} onSetup={() => {}} cameraCommand={command} panning={panning} />
    </div>
    <CanvasNavigation scope="Garden" disabled={false} selected={!!selected} panning={panning} onPan={() => setPanning(!panning)}
      onCamera={action => setCommand(previous => ({ action, targetId: selected ?? undefined, revision: (previous?.revision ?? 0) + 1 }))} />
  </>;
}

export function TimelinePreview({ inspection, bedId }: { inspection: GardenInspection; bedId?: string }) {
  const { t } = useI18n();
  const document = inspectionDocument(inspection);
  const colors = useGardenCropColors(document?.beds ?? []);
  const bed = document?.beds.find(item => item.id === bedId);
  const title = inspection.kind === 'recorded' ? inspection.event.title : inspection.kind === 'planned' ? inspection.task.title : undefined;
  return <section aria-label={t('workspace.preview')} className="flex min-h-0 min-w-0 flex-1 flex-col">
    <p className="shrink-0 truncate border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950" title={title}>
      {t('workspace.preview')} · {inspection.date}{title && ` · ${title}`}
    </p>
    <CropColorContext value={colors}>
      {bed && <ReadOnlyBed key={`${inspectionKey(inspection)}:${bed.id}`} bed={bed} compact />}
      {document && !bedId && <PreviewGarden key={inspectionKey(inspection)} document={document} />}
      {(!document || (bedId && !bed)) && <p className="p-4 text-center text-sm">
        {t(!document ? inspection.kind === 'planned' ? 'workspace.planSourceMissing' : 'workspace.noState' : 'editor.missingBedHistory')}
      </p>}
    </CropColorContext>
  </section>;
}
