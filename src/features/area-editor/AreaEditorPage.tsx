import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { EditHistoryActions } from '../../shared/ui/EditHistoryActions';
import { WorkspaceNav } from '../../shared/navigation/WorkspaceNavigation';
import { BedSuggestions } from '../suggestions/BedSuggestions';
import { ThemeToggle } from '../appearance/ThemeToggle';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { EditorScreen } from '../../shared/ui/EditorScreen';
import { PageHeader } from '../../shared/ui/PageHeader';
import { Button } from '../../shared/ui/Button';
import type { Bed } from '../beds/bed';
import type { useBedEditor } from '../bed-editor/useBedEditor';
import { AreaPlanCanvas } from './AreaPlanCanvas';
import { AreaFields } from './AreaFields';
import type { AreaFocus } from './areaViewport';
import type { GardenSaveStatus } from '../gardens/GardenSaveQueue';
import { PlanSaveStatus } from '../bed-editor/PlanSaveStatus';

export function AreaEditorPage({ gardenName, bed, editor, focus, onBack, feedback,status,historyDraft }: { gardenName?: string; bed: Bed; editor: ReturnType<typeof useBedEditor>;
  focus: AreaFocus; onBack: () => void; feedback: ReactNode; status:GardenSaveStatus; historyDraft?: boolean }) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const display = useCatalogueText();
  const [controls, setControls] = useState(true), [zoom,setZoom] = useState(0.8), heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [focus.id]);
  const { draft } = editor;
  const area = draft.plan.areas.find((item) => item.id === focus.id);
  if (!area) return null;
  const historyActions = <EditHistoryActions canUndo={editor.canUndo} canRedo={editor.canRedo} onUndo={editor.undo} onRedo={editor.redo} disabled={!!status.conflict || editor.leaving} />;
  const saveStatus = historyDraft ? t('editor.historyDraft') : <PlanSaveStatus status={status} dirty={editor.dirty} compact />;
  return <EditorScreen feedback={feedback} header={<PageHeader title={display.area(area, t)} headingRef={heading}
    back={{ label: t('editor.backBed'), onClick: () => { editor.setResizing(false); onBack(); } }} subtitle={<>{gardenName && `${gardenName} › `}{bed.name}</>}
    status={saveStatus} actions={<>
    {!phone && historyActions}
    <ThemeToggle /><WorkspaceNav />
  </>} />} toolbar={<footer className="shrink-0 border-t border-stone-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-stone-800 dark:bg-stone-900">
    <div className="flex gap-2">
      <div className="min-w-0 flex-1"><Button variant="secondary" aria-label={t('editor.zoomOut')} onClick={() => setZoom((value)=>Math.max(0.2,value/1.25))}>−</Button></div>
      <div className="min-w-0 flex-1"><Button variant="secondary" onClick={() => setZoom(0.8)}>{t('editor.fitArea')}</Button></div>
      <div className="min-w-0 flex-1"><Button variant="secondary" aria-label={t('editor.zoomIn')} onClick={() => setZoom((value)=>Math.min(3,value*1.25))}>+</Button></div>
      <div className="min-w-0 flex-1 lg:hidden"><Button variant="secondary" aria-expanded={controls} onClick={() => setControls(!controls)}>{t(controls ? 'editor.hideSettings' : 'editor.showSettings')}</Button></div>
    </div>
  </footer>}>
    {phone && <div className="phone-editor-controls">{historyActions}{saveStatus}</div>}
    {(draft.error || editor.validation) && <p role="alert" className="shrink-0 p-3 text-sm text-red-700 dark:text-red-400">{draft.error || editor.validation}</p>}
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div className="min-h-0 min-w-0 flex-1"><AreaPlanCanvas bed={bed} plan={draft.plan} selectedId={draft.selectedId} resizing={editor.resizing && !status.conflict} focus={focus} focusZoom={zoom}
        onSelect={draft.setSelectedId} onBounds={draft.bounds} /></div>
      <aside aria-label={t('editor.areaControls')} className={`${controls ? 'block' : 'hidden'} max-h-[45%] min-h-0 shrink-0 space-y-4 overflow-y-auto border-t border-stone-200 bg-white p-4 focus-within:max-h-[80%] lg:block lg:max-h-none lg:focus-within:max-h-none lg:w-80 lg:border-t-0 lg:border-l dark:border-stone-800 dark:bg-stone-900`}>
        <h2 className="font-semibold">{t('editor.areaSettings')}</h2>
        <Button variant="secondary" aria-pressed={editor.resizing} disabled={!!status.conflict || editor.leaving} onClick={() => editor.setResizing(!editor.resizing)}>{editor.resizing ? t('editor.doneResizing') : t('editor.resizeArea')}</Button>
        <AreaFields bed={bed} editor={editor} />
        <BedSuggestions editor={editor} onEditMulch={() => document.getElementById('area-mulch-controls')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })} />
      </aside>
    </div>
  </EditorScreen>;
}
