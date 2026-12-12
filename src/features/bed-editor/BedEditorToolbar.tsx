import type { ReactNode } from 'react';
import { useFieldPrefix } from '../../shared/ui/FieldScope';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { CalendarToolLabel } from '../work-calendar/CalendarToolLabel';
import { DraftHistoryButton } from '../garden-timeline/DraftHistoryButton';
import { Button } from '../../shared/ui/Button';

export type BedEditorTool = 'area' | 'bed' | 'recap' | 'suggestions';
type BedEditorToolbarProps = { tool: BedEditorTool; controlsOpen: boolean;
  onTool: (tool: 'recap' | 'suggestions') => void; disabled: boolean; readOnly?: boolean; calendarOpen?: boolean; onCalendar?: () => void;
  historyOpen?: boolean; onHistory?: () => void; workflowActions?: ReactNode; onEditArea?: () => void };

export function BedEditorToolbar({ tool, controlsOpen, onTool, disabled, onCalendar, onHistory, historyOpen = false, readOnly = false, calendarOpen = false, workflowActions, onEditArea }: BedEditorToolbarProps) {
  const { t } = useI18n();
  const prefix=useFieldPrefix();
  return <footer className="shrink-0 border-t border-stone-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 dark:border-stone-800 dark:bg-stone-900">
    {workflowActions && <div className="mx-auto mb-2 grid max-w-7xl grid-cols-2 gap-2">{workflowActions}</div>}
    <nav aria-label={t('editor.bedTools')} className="mx-auto flex max-w-7xl gap-1 [&_button]:h-full [&_button]:px-2 [&_button]:text-[11px] [&_button]:leading-tight sm:[&_button]:text-xs lg:gap-2 lg:[&_button]:px-3 lg:[&_button]:text-sm">
      {onEditArea && <Button width="auto" className="whitespace-nowrap" disabled={disabled || readOnly} onClick={onEditArea}>{t('phone.editArea')}</Button>}
      {([['recap', t('editor.summary')], ['calendar', t('editor.calendar')],
        ['suggestions', t('editor.advice')]] as const).map(([value, label]) => value === 'calendar' ?
        (onCalendar ? <div key={value} className="min-w-0 flex-1">
          <Button variant="secondary" disabled={disabled} aria-label={label} aria-pressed={calendarOpen} onClick={onCalendar}>
            <CalendarToolLabel />
          </Button>
        </div> : onHistory && <div key="history" className="min-w-0 flex-1">
          <DraftHistoryButton open={historyOpen} onToggle={onHistory} disabled={disabled} />
        </div>) : <div key={value} className="min-w-0 flex-1">
        <Button id={`${prefix}bed-tool-${value}`} aria-label={value === 'suggestions' ? t('editor.suggestions') : label} variant="secondary" disabled={disabled || readOnly} aria-pressed={controlsOpen && !calendarOpen && !historyOpen && tool === value} aria-controls={`${prefix}bed-inspector`}
          aria-expanded={controlsOpen && !calendarOpen && !historyOpen && tool === value} onClick={() => onTool(value)}>{value === 'recap' ? <><span className="sm:hidden">{t('editor.recap')}</span><span className="hidden sm:inline">{label}</span></> : label}</Button>
      </div>)}
    </nav>
  </footer>;
}
