import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import { useGardenCalendar } from '@/features/actual-state/hooks/useGardenCalendar';
import type {
  CalendarNavigation,
  CalendarPanel,
  CalendarPanelSource,
  CalendarPanelState,
} from '@/features/actual-state/types/gardenCalendar';
import { CareDueList } from '@/features/calendar/components/CareDueList';
import { DayPhotos } from '@/features/calendar/components/DayPhotos';
import { HarvestAgenda } from '@/features/calendar/components/HarvestAgenda';
import { useFocusKept } from '@/shared/hooks/useFocusKept';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { scrollPanelTop } from '@/shared/ui/scrollPanelTop';

import { CalendarAgenda } from './CalendarAgenda';
import { CalendarDaySection } from './CalendarDaySection';
import { CalendarPanelActions } from './CalendarPanelActions';
import { CalendarVersionCard } from './CalendarVersionCard';

export const calendarPanelId = 'timeline-calendar';
export const calendarButtonId = 'garden-calendar-button';

type Props = {
  source: CalendarPanelSource;
  status: CalendarPanelState;
  navigation: CalendarNavigation;
  panel: CalendarPanel;
  /** The actions on the record or activity shown. */
  selectionActions?: ReactNode;
  /** A form open in the panel, shown instead of the calendar. */
  form?: ReactNode;
};

export function GardenCalendar({ source, status, navigation, panel, selectionActions, form }: Props) {
  const { t } = useI18n();
  const { busy, refreshing } = status;
  const content = useRef<HTMLDivElement>(null);
  useFocusKept(content, busy);
  const hasForm = !!form;
  const work = useGardenCalendar(source, status, hasForm);
  useEffect(() => {
    if (hasForm) scrollPanelTop(content.current);
  }, [hasForm]);
  const { shownState } = source;
  const day = shownState.date;

  return (
    <EditorSidebar
      id={calendarPanelId}
      title={t('calendar.title')}
      focusTarget={calendarButtonId}
      onClose={panel.onClose}
      header={
        !form && (
          <CalendarPanelActions
            refreshing={refreshing}
            onRefresh={panel.onRefresh}
            onFullCalendar={panel.onFullCalendar}
          />
        )
      }
    >
      {/* Held so that a form put in place of the calendar starts at the top of the panel. */}
      <div ref={content} className="space-y-4">
        {form ?? (
          <>
            <CalendarVersionCard
              shownState={shownState}
              title={work.title}
              wholeDay={work.wholeDay}
              history={work.history}
              adjacent={work.adjacent}
              status={status}
              navigation={navigation}
            />
            <CalendarDaySection
              day={day}
              entries={work.filtered}
              marker={work.history.start}
              status={status}
              navigation={navigation}
            />
            <Button variant="secondary" disabled={busy || !panel.onAdd} onClick={() => panel.onAdd?.(day)}>
              {t('planning.addActivity')}
            </Button>
            <DayPhotos
              gardenId={source.garden.id}
              day={day}
              bedId={source.bedId ?? (work.filters.filters.bed || undefined)}
              entries={source.entries}
              disabled={busy}
            />
            <CalendarAgenda
              day={day}
              entries={work.daily}
              selection={work.selection}
              filters={work.filters}
              beds={work.beds}
              busy={busy}
              onEntry={navigation.onEntry}
            />
            {source.care && <CareDueList garden={source.care} headingLevel={3} />}
            <HarvestAgenda harvest={work.harvest} />
            {selectionActions && work.manageable && (
              <section
                aria-label={t('workspace.manageVersion')}
                className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-800"
              >
                <h3 className="text-sm font-semibold">{t('workspace.manageVersion')}</h3>
                {selectionActions}
              </section>
            )}
          </>
        )}
      </div>
    </EditorSidebar>
  );
}
