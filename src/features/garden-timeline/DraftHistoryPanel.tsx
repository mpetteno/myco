import { useState } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { EditorSidebar } from '../../shared/ui/EditorSidebar';
import { draftHistoryButtonId, draftHistoryPanelId } from './DraftHistoryButton';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { parseDay } from '../history/gardenHistory';
import { plantSelectionKey } from '../planting/plantingPlan';
import { remainingInSeedbed } from '../seedbed/recordedSeedbed';
import type { SeedbedEvent } from '../seedbed/recordedSeedbed';
import { SeedbedEventDetails } from '../seedbed/RecordedSeedbedView';
import type { WorkEntry } from '../work-calendar/workModel';
import { completedDraftWork, describeGround, draftBedAreas } from './draftHistory';
import type { DraftHistoryScope, useDraftHistory } from './draftHistory';

type Props = {
  scope: DraftHistoryScope;
  today: string;
  layouts: ReturnType<typeof useDraftHistory>;
  entries?: WorkEntry[];
  workError: boolean;
  seedbedEvents?: SeedbedEvent[];
  seedbedError: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onClose: () => void;
};

function useHistoryDate() {
  const { locale } = useI18n();
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return (value: string) => {
    const date = parseDay(value);
    return date ? format.format(date) : value;
  };
}

function GroundDetails({ details, bedScoped }: { details: ReturnType<typeof describeGround>; bedScoped?: boolean }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const date = useHistoryDate();
  return <dl className="space-y-2">
    <div>
      <dt className="font-medium">{t('draftHistory.crops')}</dt>
      <dd>{details.current.length ? details.current.map(({ plant }) => display.plant(plant)).join(', ')
        : t(details.recorded ? 'draftHistory.noCrops' : 'draftHistory.noGround')}</dd>
    </div>
    {bedScoped && <div>
      <dt className="font-medium">{t('draftHistory.previous')}</dt>
      <dd>{details.previous.length ? <ul>
        {details.previous.map(({ plant, lastDate }) => <li key={plantSelectionKey(plant)}>
          {display.plant(plant)}{plant.familyName && <> · {display.field('plant_families', plant.familyId, 'name', plant.familyName)}</>}
          {' · '}{t('draftHistory.lastRecorded', { date: date(lastDate) })}
        </li>)}
      </ul> : t('draftHistory.noPrevious')}</dd>
    </div>}
    {(details.recorded || details.mulch.length > 0) && <div>
      <dt className="font-medium">{t('draftHistory.mulch')}</dt>
      <dd>{details.mulch.length ? <ul>
        {details.mulch.map(area => <li key={`${area.bedId}:${area.id}`}>{area.layers.map(layer => display.material(layer.material)).join(' → ')}</li>)}
      </ul> : t('draftHistory.noMulch')}</dd>
    </div>}
  </dl>;
}

function RecentRecords<T>({ items, empty, render }: { items: T[]; empty: string; render: (item: T) => ReactNode }) {
  const { t } = useI18n();
  const [limit, setLimit] = useState(5);
  return items.length ? <>
    <ol className="divide-y divide-stone-200 dark:divide-stone-700 [&>li]:py-2">{items.slice(0, limit).map(render)}</ol>
    {items.length > limit && <Button variant="secondary" onClick={() => setLimit(value => value + 5)}>{t('draftHistory.more')}</Button>}
  </> : <p>{empty}</p>;
}

function HistoryLoad({ error, waiting, disabled, retry }: { error?: string; waiting: boolean; disabled?: boolean; retry: () => void }) {
  const { t } = useI18n();
  if (error) return <div className="space-y-2">
    <p role="alert">{error}</p>
    <Button variant="secondary" disabled={disabled} onClick={retry}>{t('translation.retry')}</Button>
  </div>;
  return waiting ? <p role="status">{t('workspace.readingVersion')}</p> : null;
}

function SeedbedHistory({ seedbedEvents, seedbedError, today, refreshing, onRefresh }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const date = useHistoryDate();
  if (seedbedError || !seedbedEvents) return <HistoryLoad waiting={!seedbedEvents} disabled={refreshing} retry={onRefresh}
    error={seedbedError ? t('draftHistory.loadSeedbedError') : undefined} />;
  const groups = remainingInSeedbed(seedbedEvents, today)
    .sort((a, b) => display.plant(a.plant).localeCompare(display.plant(b.plant), locale));
  const events = seedbedEvents.filter(event => event.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order);
  return <>
    <section className="space-y-2">
      <h3 className="font-semibold">{t('draftHistory.balance')}</h3>
      {groups.length ? <ul className="space-y-1">
        {groups.map(group => <li key={group.key}>{display.plant(group.plant)} · {t('seedbed.remaining', { count: group.count })}</li>)}
      </ul> : <p>{t('seedbed.noRemaining')}</p>}
    </section>
    <section>
      <h3 className="font-semibold">{t('draftHistory.seedbedWork')}</h3>
      <RecentRecords items={events} empty={t('draftHistory.noSeedbedWork')} render={event => {
        const type = event.kind === 'loss' ? 'seedbed_loss' : event.kind === 'discard' ? 'seedbed_discard' : event.kind;
        return <li key={event.id}><SeedbedEventDetails event={event} heading={`${t(`timeline.${type}`)} · ${date(event.date)}`} /></li>;
      }} />
    </section>
  </>;
}

export function DraftHistoryPanel(props: Props) {
  const { scope, layouts, entries, today, workError, refreshing, onRefresh } = props;
  const { t } = useI18n();
  const date = useHistoryDate();
  const bed = scope.kind === 'bed' ? scope.bed : undefined;
  const ground = layouts.ground;
  const latest = ground?.latest;
  const parts = bed && ground ? draftBedAreas(bed) : undefined;
  const title = bed?.name ?? t(scope.kind === 'seedbed' ? 'draftHistory.seedbed' : 'draftHistory.garden');
  const names = new Map(latest?.document.beds.map(item => [item.id, item.name]));
  return <EditorSidebar open id={draftHistoryPanelId} title={t('draftHistory.title')} subtitle={title}
    focusTarget={draftHistoryButtonId} onClose={props.onClose}>
    <div className="space-y-4 text-sm">
      {scope.kind === 'seedbed' ? <SeedbedHistory {...props} /> : <>
        <section className="space-y-3">
          <HistoryLoad waiting={!ground} retry={layouts.retry} error={layouts.error ? t('draftHistory.loadLayoutError') : undefined} />
          {ground && (latest ? <>
            <p className="text-stone-600 dark:text-stone-300">{t('draftHistory.lastRecorded', { date: date(latest.date) })}</p>
            {bed && parts ? <>
              <h3 className="font-semibold">{t('draftHistory.ground')}</h3>
              {parts.areas.length ? <>
                {parts.areas.map(({ area, bounds }, index) => <details key={area.id} open>
                  <summary className="cursor-pointer font-semibold">
                    {t('editor.areaNumber', { number: index + 1 })}{area.kind === 'unplanted' && area.name ? ` · ${area.name}` : ''}
                  </summary>
                  <GroundDetails details={describeGround(ground, [bounds], true)} bedScoped />
                </details>)}
                {parts.remainder.length > 0 && <details>
                  <summary className="cursor-pointer font-semibold">{t('draftHistory.restOfBed')}</summary>
                  <GroundDetails details={describeGround(ground, parts.remainder, true)} bedScoped />
                </details>}
              </> : <GroundDetails details={describeGround(ground, [bed], true)} bedScoped />}
            </> : latest.document.beds.length ? latest.document.beds.map(item => <section key={item.id} className="space-y-1">
              <h3 className="font-semibold">{item.name}</h3>
              <GroundDetails details={describeGround(ground, [item], false)} />
            </section>) : <p>{t('draftHistory.noBeds')}</p>}
          </> : <p>{t('draftHistory.noState')}</p>)}
        </section>
        <section className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-800">
          <h3 className="font-semibold">{t('draftHistory.work')}</h3>
          {workError || !entries ? <HistoryLoad waiting={!entries} disabled={refreshing} retry={onRefresh}
            error={workError ? t('draftHistory.loadWorkError') : undefined} />
            : <RecentRecords key={bed?.id ?? 'garden'} items={completedDraftWork(entries, today, bed?.id)}
              empty={t('draftHistory.noWork')} render={entry => <li key={entry.id}>
                <p className="font-medium">{entry.title}</p>
                <p className="text-stone-600 dark:text-stone-300">
                  {date(entry.date)} · {t(`timeline.${entry.event?.kind === 'layout' && !entry.task ? 'layout' : entry.activityType}`)}
                  {' · '}{entry.bedId ? entry.bedName ?? names.get(entry.bedId) ?? (bed?.id === entry.bedId ? bed.name : t('editor.bed')) : t('draftHistory.garden')}
                  {entry.task?.areaNumber ? ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}` : ''}
                </p>
                {entry.notes && <p className="mt-1 whitespace-pre-wrap">{entry.notes}</p>}
              </li>} />}
        </section>
      </>}
    </div>
  </EditorSidebar>;
}
