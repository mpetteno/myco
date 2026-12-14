import { activityTypeLabels } from '@/domain/activities/workModel';
import type { WorkEntry } from '@/domain/activities/workModel';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { PlantOutcomeDetails } from '@/features/actual-state/components/PlantOutcomeDetails';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { completedDraftWork, describeGround, draftBedAreas } from '@/features/drafts/hooks/draftHistory';
import type { DraftHistory, DraftHistoryScope } from '@/features/drafts/hooks/draftHistory';
import { useHistoryDate } from '@/features/drafts/hooks/useHistoryDate';
import { BedAreaScopeField } from '@/features/layout-editor/bed/components/inspector/BedAreaScopeField';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText, outlinedCard } from '@/shared/ui/classNames';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { Hint } from '@/shared/ui/Hint';

import { draftHistoryButtonId, draftHistoryPanelId } from './DraftHistoryButton';
import { GroundDetails } from './GroundDetails';
import { GroundDisclosure } from './GroundDisclosure';
import { HistoryLoad } from './HistoryLoad';
import { RecentRecords } from './RecentRecords';
import { SeedbedHistory } from './SeedbedHistory';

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
      id={draftHistoryPanelId}
      title={t('draftHistory.title')}
      display={{ phoneFull: true }}
      header={{ subtitle: title }}
      close={{ focusTarget: draftHistoryButtonId, onClose: props.onClose }}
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
