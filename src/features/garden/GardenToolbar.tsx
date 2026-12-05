import type { CSSProperties, ReactNode } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { CalendarToolLabel } from '../work-calendar/CalendarToolLabel';
import { Button } from '../../shared/ui/Button';
import { GardenSettingsAction } from './GardenSettingsAction';
import { GardenSummaryButton } from './GardenSummary';
import { gardenAdviceButton, gardenAdvicePanel } from './GardenAdvice';
import { useScopedId } from '../../shared/ui/FieldScope';
import { DraftHistoryButton } from '../garden-timeline/DraftHistoryButton';
import type { GardenPanel } from './GardenPanels';
import type { GardenDimensions } from './garden';

type GardenToolbarProps = {
  workflowAction?: ReactNode; secondaryAction?: ReactNode;
  dimensions: GardenDimensions | null; hasSelection: boolean;
  onOpen: (panel: GardenPanel) => void; onEditBed: () => void; onResizeBed: () => void;
  onCalendar?: () => void;
  onHistory?: () => void;
  historyOpen?: boolean;
  summaryOpen?: boolean;
  advice?: boolean;
  adviceOpen?: boolean;
  addOpen?: boolean;
  settingsOpen?: boolean;
  onGardenSettings?: () => void;
  calendarOpen?: boolean; bedScope?: boolean; readOnly?: boolean; disabled?: boolean;
  resizing?: boolean; selectedBedName?: string;
};

export function GardenToolbar({ dimensions, hasSelection, onOpen, onEditBed, onResizeBed, onCalendar, onHistory, historyOpen = false, summaryOpen = false, advice = false, adviceOpen = false, addOpen = false, settingsOpen = false, onGardenSettings, bedScope = false, readOnly = false, disabled = false, resizing = false, selectedBedName, calendarOpen = false, workflowAction, secondaryAction }: GardenToolbarProps) {
  const { t } = useI18n();
  const addButtonId = useScopedId('garden-add-bed-button');
  const addPanelId = useScopedId('garden-add-bed');
  const adviceButtonId = useScopedId(gardenAdviceButton);
  const advicePanelId = useScopedId(gardenAdvicePanel);
  const hasGarden = !!dimensions;
  const columns = (hasSelection ? 4 : 3) + Number(!!onCalendar || !!onHistory) + Number(!!onGardenSettings) + Number(advice);
  return <footer inert={disabled} className="shrink-0 border-t border-stone-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 dark:border-stone-800 dark:bg-stone-900">
    <div className="mx-auto max-w-7xl space-y-2">
      {workflowAction && <div className="grid gap-1 grid-cols-2 sm:gap-2">{workflowAction}{secondaryAction}</div>}
      <nav style={{ '--garden-tool-columns': columns } as CSSProperties} aria-label={t('editor.gardenTools')}
        className={`grid grid-cols-[repeat(var(--garden-tool-columns),minmax(0,1fr))] gap-1 ${advice ? 'max-[419px]:grid-cols-4' : ''} [&_button]:h-full [&_button]:px-1 [&_button]:py-1 [&_button]:text-xs [&_button]:leading-tight [&_button]:wrap-anywhere max-[379px]:[&_button]:text-[11px] sm:flex sm:gap-2 sm:[&_button]:px-3 sm:[&_button]:text-sm`}>
        {hasSelection ? <>
          <div className="min-w-0 flex-1"><Button disabled={readOnly} title={selectedBedName ? t('editor.editNamed', { name: selectedBedName }) : undefined} onClick={onEditBed}>{t('editor.editBed')}</Button></div>
          <div className="min-w-0 flex-1"><Button variant="secondary" disabled={readOnly} aria-pressed={resizing}
          aria-label={t(resizing ? 'editor.doneResizing' : 'editor.resizeBed')} onClick={onResizeBed}>
            <svg aria-hidden="true" className="mx-auto min-[380px]:hidden" width="18" height="18" viewBox="0 0 24 24"
              fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              {resizing ? <path d="m5 12 4 4L19 6" /> : <path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" />}
            </svg>
            <span className="hidden min-[380px]:inline">{t(resizing ? 'editor.doneResizing' : 'editor.resizeBed')}</span>
          </Button></div>
          <div className="min-w-0 flex-1"><GardenSummaryButton bedSelected open={summaryOpen} onToggle={() => onOpen('bed-recap')} /></div>
        </> : <>
          <div className="min-w-0 flex-1"><Button id={addButtonId} variant={addOpen ? 'secondary' : 'primary'} disabled={!hasGarden || readOnly || bedScope}
            aria-pressed={addOpen} aria-expanded={addOpen} aria-controls={addOpen ? addPanelId : undefined}
            onClick={() => onOpen('add')}>{t('editor.addBed')}</Button></div>
          <div className="min-w-0 flex-1"><GardenSummaryButton bedSelected={false} disabled={!hasGarden}
            open={summaryOpen} onToggle={() => onOpen('recap')} /></div>
        </>}
        {advice && <div className="min-w-0 flex-1"><Button id={adviceButtonId} variant="secondary" disabled={readOnly}
          aria-expanded={adviceOpen} aria-pressed={adviceOpen} aria-controls={adviceOpen ? advicePanelId : undefined}
          onClick={() => onOpen('advice')}>{t('editor.advice')}</Button></div>}
        {onCalendar && <div className="min-w-0 flex-1"><Button variant="secondary" onClick={onCalendar} aria-label={t('editor.calendar')} aria-pressed={calendarOpen}><CalendarToolLabel /></Button></div>}
        {onHistory && <div className="min-w-0 flex-1"><DraftHistoryButton open={historyOpen} onToggle={onHistory} /></div>}
        {onGardenSettings && <div className="min-w-0 flex-1"><GardenSettingsAction onClick={onGardenSettings} open={settingsOpen} /></div>}
        <div className="min-w-0 flex-1"><Button variant="secondary" aria-haspopup="dialog" aria-label={hasSelection ? t('editor.moreBedActions') : t('editor.moreGardenActions')} onClick={() => onOpen('actions')}>{t('editor.more')}</Button></div>
      </nav>
    </div>
  </footer>;
}
