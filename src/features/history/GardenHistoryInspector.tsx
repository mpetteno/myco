import { useI18n } from '../../shared/i18n/I18nProvider';
import { DeleteHistoryPrompt } from './DeleteHistoryPrompt';
import { Button } from '../../shared/ui/Button';
import { Sheet } from '../../shared/ui/Sheet';
import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { useGuardedBack } from '../../shared/navigation/WorkspaceNavigation';
import { GardenEventForm } from './GardenEventForm';
import type { useGardenHistory } from './useGardenHistory';
import { ActivityForm } from '../activities/ActivityForm';
import { ActivityActions } from '../activities/ActivityActions';
import { WorkCalendar } from '../work-calendar/WorkCalendar';
import { PlantOutcomeDetails } from '../garden-timeline/PlantStatistics';

export function GardenHistoryInspector({ history, onReload, inspectionOnly = false, onFullCalendar, visible = true, onClose, showClose = true }: {
  history: ReturnType<typeof useGardenHistory>; onReload: () => Promise<void>; inspectionOnly?: boolean; onFullCalendar?: () => void; visible?: boolean; onClose?: () => void; showClose?: boolean;
}) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const closePhone = useGuardedBack(onClose ?? history.close);
  if (!history.open) return null;
  const garden = history.getCurrent();
  const content = <>
      <p className="break-words text-xs font-medium">{garden.name} · {history.bedId ? garden.beds.find(bed => bed.id === history.bedId)?.name ?? t('calendar.recordedBed') : t('history.allBeds')}{history.current && ` · ${t('history.currentPlan')}`}</p>
      {!history.current ? <section aria-label={t('history.recordedState')} className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950">
        <p className="break-words">{history.selected ? `${t('history.readOnly')} · ${history.selected.date} · ${history.selected.title}` : t('history.noState', { date: history.date })}</p>
        {history.selected?.plantOutcome && <PlantOutcomeDetails outcome={history.selected.plantOutcome} notes={history.selected.notes} />}
        <Button variant="secondary" disabled={history.saving} onClick={history.returnToPlan}>{t('history.returnPlan')}</Button>
      </section> : null}
      {history.error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{history.error}</p>}
      {history.activityForm ? <ActivityForm beds={garden.beds} bedId={history.bedId}
        onSave={history.commitActivity} onReload={onReload} onCancel={() => history.setActivityForm(false)} /> : history.recording && history.current ? <GardenEventForm latestDate={history.events.at(-1)?.date} onSave={history.save} onReload={onReload} onCancel={() => history.setRecording(false)} /> : <>
        <WorkCalendar garden={garden} visible={visible} editor={history} onFullCalendar={onFullCalendar} onOpenHistory={async entry => { if (entry.event) await history.select(entry.event); }} />
          {history.selected && <section aria-label={t('history.selectedActions')} className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-700"><h3 className="text-xs font-semibold">{t('history.selected')}</h3>
            <Button variant="secondary" disabled={history.loading || history.saving} onClick={() => void history.startHistoryEdit(true)}>{t('history.editRecord')}</Button>
            <Button variant="danger" disabled={history.loading || history.saving} onClick={() => history.setDeleting({ event: history.selected!, requestId: crypto.randomUUID() })}>{t('history.deleteEntry')}</Button>
          </section>}
        <details className="border-t border-stone-200 pt-3 dark:border-stone-700"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t('history.recordWork')}</summary>
        <div className="space-y-2 pt-2">
          <p className="text-xs text-stone-500">{t('history.recordHelp')}</p>
          <Button variant="secondary" disabled={history.loading || history.saving} onClick={() => void history.startHistoryEdit()}>
            {history.bedId ? t('history.addBed') : t('history.addGarden')}
          </Button>
          {!inspectionOnly && <ActivityActions history={history} />}
          {!inspectionOnly && history.current && !history.bedId && <Button disabled={history.loading || history.saving} onClick={() => history.setRecording(true)}>{t('record.garden')}</Button>}
        </div></details>
      </>}
    <DeleteHistoryPrompt history={history} />
  </>;
  if (phone) return <Sheet phoneFull title={t('editor.calendar')} phoneBackLabel={t('history.closeCalendar')}
    onClose={closePhone} dismissible={!history.saving}>
    <div aria-label={t('history.editorCalendar')} className="space-y-4">{content}</div>
  </Sheet>;
  return <aside aria-label={t('history.editorCalendar')} className="flex max-h-[55%] min-h-0 shrink-0 flex-col border-t border-stone-200 bg-white lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-stone-800 dark:bg-stone-900">
    <header className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-stone-200 px-4 dark:border-stone-800">
      <h2 className="mr-auto font-semibold">{t('editor.calendar')}</h2>
      {showClose && <button type="button" disabled={history.saving} onClick={onClose ?? history.close} className="min-h-11 cursor-pointer rounded-lg px-2 text-sm focus-visible:outline-2 focus-visible:outline-green-600">{t('history.closeCalendar')}</button>}
    </header>
    <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4">
      {content}
    </div>
  </aside>;
}
