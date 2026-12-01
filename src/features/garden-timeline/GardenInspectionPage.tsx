import { useEffect, useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { Sheet } from '../../shared/ui/Sheet';
import type { EditorHeaderRenderer } from './WorkspaceHeader';
import { GardenSettingsAction } from '../garden/GardenSettingsAction';
import { GardenCanvas } from '../garden/GardenCanvas';
import { GardenRecap } from '../garden/GardenRecap';
import { CropColorContext, useGardenCropColors } from '../planting/CropColorContext';
import { CanvasNavigation } from '../plan-camera/CanvasNavigation';
import type { CameraCommand } from '../plan-camera/planCamera';
import { inspectionDocument, inspectionKey } from './gardenTimeline';
import type { GardenInspection } from './gardenTimeline';
import { dayKey } from '../history/gardenHistory';
import { ReadOnlyBed } from './TimelinePreview';
import { TimelineSelectionActions } from './TimelineSelectionActions';
import type { SelectionAction } from './TimelineSelectionActions';
import type { ReactNode } from 'react';

type Props = {
  renderHeader: EditorHeaderRenderer;
  inspection: GardenInspection;
  busy: boolean;
  loading: boolean;
  onDrafts: () => void;
  onSettings: () => void;
  onAction: (action: SelectionAction, inspection: GardenInspection) => void;
  calendar: ReactNode;
  onCalendar: () => void;
};

export function GardenInspectionPage({ inspection, busy, loading, onDrafts, onSettings, onAction, renderHeader, calendar, onCalendar }: Props) {
  const { t } = useI18n();
  const document = inspectionDocument(inspection);
  const [selected, setSelected] = useState<string | null>(null);
  const [bedId, setBedId] = useState<string>();
  const [panel, setPanel] = useState<'summary' | 'more'>();
  const [command, setCommand] = useState<CameraCommand>();
  const [panning, setPanning] = useState(false);
  const key = inspectionKey(inspection);
  useEffect(() => {
    setSelected(null); setBedId(undefined); setPanning(false); setCommand(undefined); setPanel(undefined);
  }, [key]);
  const colors = useGardenCropColors(document?.beds ?? []);
  const bed = document?.beds.find(value => value.id === bedId);
  const selectedBed = document?.beds.find(value => value.id === selected);
  const summaryBed = bed ?? selectedBed;

  return <section data-garden-page="inspect" className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
    {renderHeader({ title: bed?.name, subtitle: bed ? `${bed.widthCm} × ${bed.lengthCm} cm` : undefined, focusKey: bed?.id,
      back: bed ? () => setBedId(undefined) : undefined })}
    <span data-inspection-kind={inspection.kind} className="sr-only" aria-live="polite">
      {inspection.kind === 'planned' ? t('timeline.planned', { date: inspection.date })
        : t(inspection.date === dayKey() ? 'workspace.current' : 'workspace.past', { date: inspection.date })}
    </span>
    <div className={`flex min-h-0 flex-1 flex-col lg:flex-row ${calendar ? 'editor-calendar-layout' : ''}`}>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <CropColorContext value={colors}>
          {document ? bed ? <ReadOnlyBed key={`${key}:${bed.id}`} bed={bed} compact={!!calendar} /> : <>
            <div className="min-h-0 flex-1">
              <GardenCanvas key={key} dimensions={document.dimensions} beds={document.beds} readOnly allowReadOnlyOpen selectedBedId={selected}
                onSelectBed={setSelected} onEditBed={setBedId} onMoveBed={() => {}} onResizeBed={() => {}} onSetup={() => {}}
                cameraCommand={command} panning={panning} />
            </div>
            <CanvasNavigation scope="Garden" disabled={false} selected={!!selectedBed} panning={panning} onPan={() => setPanning(!panning)}
                onCamera={action => setCommand(previous => ({ action, targetId: selected ?? undefined, revision: (previous?.revision ?? 0) + 1 }))} />
          </> : <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            {loading ? <p role="status" className="text-sm">{t('workspace.readingVersion')}</p> : <>
              <p className="text-sm">{t(inspection.kind === 'planned' ? 'workspace.planSourceMissing' : 'workspace.noState')}</p>
              <div className="max-w-xs"><Button onClick={onDrafts}>{t('workspace.openDrafts')}</Button></div>
            </>}
          </div>}
          {panel === 'summary' && document && <Sheet title={t('editor.summary')} onClose={() => setPanel(undefined)}>
            <GardenRecap scope={summaryBed ? 'bed' : 'garden'}
              garden={summaryBed ? { ...document, name: summaryBed.name, dimensions: summaryBed, beds: [summaryBed] } : document} />
          </Sheet>}
        </CropColorContext>
      </div>
      {calendar}
    </div>
    <footer className="shrink-0 border-t border-stone-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 dark:border-stone-800 dark:bg-stone-900">
      <nav aria-label={t('editor.gardenTools')} className="mx-auto flex max-w-7xl gap-1 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-1 [&>button]:text-xs sm:gap-2 sm:[&>button]:px-3 sm:[&>button]:text-sm">
        {!bed && selectedBed && <Button onClick={() => setBedId(selectedBed.id)}>{t('workspace.inspectBed')}</Button>}
        <Button variant="secondary" disabled={!document} onClick={() => setPanel('summary')}>{t('editor.summary')}</Button>
        <Button variant="secondary" aria-pressed={!!calendar} onClick={onCalendar}>{t('editor.calendar')}</Button>
        {!bed && <GardenSettingsAction onClick={onSettings} disabled={busy} />}
        <Button variant="secondary" onClick={() => setPanel('more')}>{t('editor.more')}</Button>
      </nav>
    </footer>
    {panel === 'more' && <Sheet title={t('editor.moreGardenActions')} onClose={() => setPanel(undefined)}>
      <div className="space-y-3">
        {!bed && <Button variant="secondary" onClick={() => { setPanel(undefined); onDrafts(); }}>{t('workspace.openDrafts')}</Button>}
        <TimelineSelectionActions inspection={inspection} busy={busy} showRecordedDate={false} onAction={(action, selection) => {
          setPanel(undefined);
          onAction(action, selection);
        }} />
      </div>
    </Sheet>}
  </section>;
}
