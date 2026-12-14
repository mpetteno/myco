import { useState } from 'react';
import type { ReactNode } from 'react';

import { activityTypeLabels } from '@/domain/activities/workModel';
import type { WorkEntry } from '@/domain/activities/workModel';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { parseDay } from '@/domain/records/gardenHistory';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { PlantOutcomeDetails } from '@/features/actual-state/components/PlantOutcomeDetails';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { completedDraftWork, describeGround, draftBedAreas } from '@/features/drafts/hooks/draftHistory';
import type { DraftHistory, DraftHistoryScope, GroundSummary } from '@/features/drafts/hooks/draftHistory';
import { BedAreaScopeField } from '@/features/layout-editor/bed/components/inspector/BedAreaScopeField';
import { SeedbedEventDetails } from '@/features/seedbed/components/RecordedSeedbedView';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { mutedText, subduedText, outlinedCard } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { Hint } from '@/shared/ui/Hint';

import { draftHistoryButtonId, draftHistoryPanelId } from './DraftHistoryButton';

/** How many records a list shows at first, and how many more each time it is asked for more. */
const RECORDS_PER_STEP = 5;

type Props = {
  scope: DraftHistoryScope;
  today: string;
  layouts: DraftHistory;
  entries?: readonly WorkEntry[];
  workError: boolean;
  seedbedEvents?: readonly SeedbedEvent[];
  seedbedError: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  onClose: () => void;
  onSelectArea?: (id: string | null) => void;
};

function useHistoryDate() {
  const { locale } = useI18n();
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return (value: string) => {
    const date = parseDay(value);
    return date ? format.format(date) : value;
  };
}

function useRecordedCropNames() {
  const display = useCatalogueText();
  return ({ current }: GroundSummary) => current.map(({ plant }) => display.plant(plant)).join(', ');
}

function GroundDisclosure({ title, details }: { title: string; details: GroundSummary }) {
  const { t } = useI18n();
  const cropNames = useRecordedCropNames()(details);
  const description = cropNames
    ? `${t('draftHistory.crops')} · ${cropNames}`
    : t(details.recorded ? 'draftHistory.noRecordedCrops' : 'draftHistory.noRecordedGround');
  return (
    <Disclosure title={title} description={description}>
      <GroundDetails details={details} bedScoped hideCurrent />
    </Disclosure>
  );
}

function GroundDetails({
  details,
  bedScoped,
  hideCurrent,
}: {
  details: GroundSummary;
  bedScoped?: boolean;
  hideCurrent?: boolean;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const date = useHistoryDate();
  const cropNames = useRecordedCropNames();
  return (
    <dl className="space-y-3">
      {!hideCurrent && (
        <div>
          <dt className="font-medium">{t('draftHistory.crops')}</dt>
          <dd>{cropNames(details) || t(details.recorded ? 'draftHistory.noCrops' : 'draftHistory.noGround')}</dd>
        </div>
      )}
      {bedScoped && (
        <div>
          <dt className="font-medium">{t('draftHistory.previous')}</dt>
          <dd>
            {details.previous.length ? (
              <ul className="space-y-2">
                {details.previous.map(({ plant, lastDate }) => (
                  <li key={plantSelectionKey(plant)}>
                    <div>
                      {display.plant(plant)}
                      {plant.familyName && (
                        <> · {display.field('plant_families', plant.familyId, 'name', plant.familyName)}</>
                      )}
                    </div>
                    <div className={`text-xs ${mutedText}`}>
                      {t('draftHistory.lastRecorded', { date: date(lastDate) })}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={mutedText}>{t('draftHistory.noPrevious')}</p>
            )}
          </dd>
        </div>
      )}
      {(details.recorded || details.mulch.length > 0) && (
        <div>
          <dt className="font-medium">{t('draftHistory.mulch')}</dt>
          <dd>
            {details.mulch.length ? (
              <ul>
                {details.mulch.map((area) => (
                  <li key={`${area.bedId}:${area.id}`}>
                    {area.layers.map((layer) => display.material(layer.material)).join(' → ')}
                  </li>
                ))}
              </ul>
            ) : (
              t('draftHistory.noMulch')
            )}
          </dd>
        </div>
      )}
    </dl>
  );
}

function RecentRecords<T>({
  items,
  empty,
  render,
}: {
  items: readonly T[];
  empty: string;
  render: (item: T) => ReactNode;
}) {
  const { t } = useI18n();
  const [limit, setLimit] = useState(RECORDS_PER_STEP);
  return items.length ? (
    <>
      <ol className="divide-y divide-stone-200 dark:divide-stone-700 [&>li]:py-2">
        {items.slice(0, limit).map(render)}
      </ol>
      {items.length > limit && (
        <Button variant="secondary" onClick={() => setLimit((value) => value + RECORDS_PER_STEP)}>
          {t('draftHistory.more')}
        </Button>
      )}
    </>
  ) : (
    <p>{empty}</p>
  );
}

function HistoryLoad({
  error,
  waiting,
  disabled,
  retry,
}: {
  error?: string;
  waiting: boolean;
  disabled?: boolean;
  retry: () => void;
}) {
  const { t } = useI18n();
  if (error)
    return (
      <div className="space-y-2">
        <p role="alert">{error}</p>
        <Button variant="secondary" disabled={disabled} onClick={retry}>
          {t('translation.retry')}
        </Button>
      </div>
    );
  return waiting ? <p role="status">{t('workspace.readingVersion')}</p> : null;
}

function SeedbedHistory({ seedbedEvents, seedbedError, today, refreshing, onRefresh }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const date = useHistoryDate();
  if (seedbedError || !seedbedEvents)
    return (
      <HistoryLoad
        waiting={!seedbedEvents}
        disabled={refreshing}
        retry={onRefresh}
        error={seedbedError ? t('draftHistory.loadSeedbedError') : undefined}
      />
    );
  const groups = remainingInSeedbed(seedbedEvents, today).sort((a, b) =>
    display.plant(a.plant).localeCompare(display.plant(b.plant), locale),
  );
  const events = seedbedEvents
    .filter((event) => event.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order);
  return (
    <>
      <section className="space-y-2">
        <h3 className="font-semibold">{t('draftHistory.balance')}</h3>
        {groups.length ? (
          <ul className="space-y-1">
            {groups.map((group) => (
              <li key={group.key}>
                {display.plant(group.plant)} · {t('seedbed.remaining', { count: group.count })}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('seedbed.noRemaining')}</p>
        )}
      </section>
      <section>
        <h3 className="font-semibold">{t('draftHistory.seedbedWork')}</h3>
        <RecentRecords
          items={events}
          empty={t('draftHistory.noSeedbedWork')}
          render={(event) => {
            const type =
              event.kind === 'loss' ? 'seedbed_loss' : event.kind === 'discard' ? 'seedbed_discard' : event.kind;
            return (
              <li key={event.id}>
                <SeedbedEventDetails event={event} heading={`${t(activityTypeLabels[type])} · ${date(event.date)}`} />
              </li>
            );
          }}
        />
      </section>
    </>
  );
}

export function DraftHistoryPanel(props: Props) {
  const { scope, layouts, entries, today, workError, refreshing, onRefresh } = props;
  const { t } = useI18n();
  const date = useHistoryDate();
  const display = useCatalogueText();
  const bedScope = scope.kind === 'bed' ? scope : undefined;
  const bed = bedScope?.bed;
  const parts = bedScope ? draftBedAreas(bedScope.bed, bedScope.plan) : undefined;
  const selected = parts?.areas.find(({ area }) => area.id === bedScope?.areaId);
  const areaId = selected?.area.id;
  const ground = layouts.ground;
  const latest = ground?.latest;
  const title = bed?.name ?? t(scope.kind === 'seedbed' ? 'draftHistory.seedbed' : 'draftHistory.garden');
  const names = new Map(latest?.document.beds.map((item) => [item.id, item.name]));
  return (
    <EditorSidebar
      open
      phoneFull
      id={draftHistoryPanelId}
      title={t('draftHistory.title')}
      subtitle={title}
      focusTarget={draftHistoryButtonId}
      onClose={props.onClose}
    >
      <div className="space-y-4 text-sm">
        {props.onSelectArea && parts && (
          <BedAreaScopeField
            id="bed-history-area"
            areas={parts.areas.map(({ area }) => area)}
            selectedId={areaId}
            onSelect={props.onSelectArea}
          />
        )}
        {scope.kind === 'seedbed' ? (
          <SeedbedHistory {...props} />
        ) : (
          <>
            <section className="space-y-3">
              <HistoryLoad
                waiting={!ground}
                retry={layouts.retry}
                error={layouts.error ? t('draftHistory.loadLayoutError') : undefined}
              />
              {ground &&
                (latest ? (
                  <>
                    <p className={subduedText}>{t('draftHistory.lastRecorded', { date: date(latest.date) })}</p>
                    {bed && parts ? (
                      <>
                        <h3 className="font-semibold">
                          {t(selected ? 'draftHistory.areaGround' : 'draftHistory.ground')}
                        </h3>
                        {selected ? (
                          <div className={outlinedCard}>
                            <GroundDetails
                              details={describeGround(ground, [selected.bounds], { includePrevious: true })}
                              bedScoped
                            />
                          </div>
                        ) : parts.areas.length ? (
                          <>
                            {parts.areas.map(({ area, bounds }, index) => (
                              <GroundDisclosure
                                key={area.id}
                                title={`${t('editor.areaNumber', { number: index + 1 })} · ${area.kind === 'unplanted' && area.name ? area.name : display.area(area, t)}`}
                                details={describeGround(ground, [bounds], { includePrevious: true })}
                              />
                            ))}
                            {parts.remainder.length > 0 && (
                              <GroundDisclosure
                                title={t('draftHistory.restOfBed')}
                                details={describeGround(ground, parts.remainder, { includePrevious: true })}
                              />
                            )}
                          </>
                        ) : (
                          <GroundDetails details={describeGround(ground, [bed], { includePrevious: true })} bedScoped />
                        )}
                      </>
                    ) : latest.document.beds.length ? (
                      latest.document.beds.map((item) => (
                        <section key={item.id} className="space-y-1">
                          <h3 className="font-semibold">{item.name}</h3>
                          <GroundDetails details={describeGround(ground, [item], { includePrevious: false })} />
                        </section>
                      ))
                    ) : (
                      <p>{t('draftHistory.noBeds')}</p>
                    )}
                  </>
                ) : (
                  <p>{t('draftHistory.noState')}</p>
                ))}
            </section>
            <section className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-800">
              <h3 className="font-semibold">{t('draftHistory.work')}</h3>
              {workError || !entries ? (
                <HistoryLoad
                  waiting={!entries}
                  disabled={refreshing}
                  retry={onRefresh}
                  error={workError ? t('draftHistory.loadWorkError') : undefined}
                />
              ) : (
                <RecentRecords
                  key={areaId ?? bed?.id ?? 'garden'}
                  items={completedDraftWork(entries, today, bed?.id, areaId)}
                  empty={t('draftHistory.noWork')}
                  render={(entry) => (
                    <li key={entry.id}>
                      <p className="font-medium">{entry.title}</p>
                      <Hint>
                        {date(entry.date)} ·{' '}
                        {t(
                          activityTypeLabels[
                            entry.event?.kind === 'layout' && !entry.task ? 'layout' : entry.activityType
                          ],
                        )}
                        {' · '}
                        {entry.bedId
                          ? (entry.bedName ??
                            names.get(entry.bedId) ??
                            (bed?.id === entry.bedId ? bed.name : t('editor.bed')))
                          : t('draftHistory.garden')}
                        {entry.task?.areaNumber
                          ? ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}`
                          : ''}
                      </Hint>
                      {entry.event?.plantOutcome ? (
                        <PlantOutcomeDetails outcome={entry.event.plantOutcome} notes={entry.notes} showDate={false} />
                      ) : (
                        entry.notes && <p className="mt-1 whitespace-pre-wrap">{entry.notes}</p>
                      )}
                    </li>
                  )}
                />
              )}
            </section>
          </>
        )}
      </div>
    </EditorSidebar>
  );
}
