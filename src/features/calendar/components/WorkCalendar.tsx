import { useState } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { useCalendarCare } from '@/features/calendar/hooks/useCalendarCare';
import { useWorkCalendar } from '@/features/calendar/hooks/useWorkCalendar';
import type { CareGarden } from '@/features/calendar/types/careDue';
import type { CalendarHost } from '@/features/calendar/types/workCalendar';
import { shownDay } from '@/features/calendar/utils/workCalendarState';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { CareDueSection } from './CareDueSection';
import { DesktopWorkCommands } from './DesktopWorkCommands';
import { GardenChoice } from './GardenChoice';
import { HarvestAgenda } from './HarvestAgenda';
import { MonthDays } from './MonthDays';
import { MonthGrid } from './MonthGrid';
import { MonthLegend } from './MonthLegend';
import { MonthSteps } from './MonthSteps';
import { PhoneWorkCommands } from './PhoneWorkCommands';
import { WorkAgenda } from './WorkAgenda';
import { WorkDayPhotos } from './WorkDayPhotos';
import { WorkFilterFields } from './WorkFilterFields';

type Props = {
  garden: SavedGarden;
  /** What the care to do of that garden is worked out from. */
  care: CareGarden;
  visible: boolean;
  planRequest?: { title: string; revision: number };
  onOpenSync?: () => void;
  host: CalendarHost;
};

/** The work of one garden, several or all of them, by month and in an agenda; see useWorkCalendar. */
export function WorkCalendar({ garden, care: careGarden, visible, planRequest, onOpenSync, host: timeline }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const work = useWorkCalendar({ garden, visible, host: timeline, planRequest });
  const care = useCalendarCare(careGarden, work);
  const { dates, filters, status } = work;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const busy = status.loading || status.opening;
  const day = shownDay(dates.range);
  const refresh = { disabled: busy || status.refreshing, onRefresh: work.refresh };
  const planning = (
    <>
      <Button
        disabled={busy}
        onClick={() => {
          setToolsOpen(false);
          work.plan();
        }}
      >
        {t('calendar.plan')}
      </Button>
      <Button
        variant="secondary"
        disabled={busy || !work.add}
        onClick={() => {
          setToolsOpen(false);
          work.add?.();
        }}
      >
        {t('planning.addActivity')}
      </Button>
    </>
  );
  const fields = (
    <WorkFilterFields values={filters.values} beds={work.beds} gardenName={work.gardenName} onChange={filters.change} />
  );
  const gardenChoice = <GardenChoice gardens={work.gardens} values={filters.values} onChange={filters.change} />;
  return (
    <div className="space-y-4">
      {!phoneLayout && (
        <DesktopWorkCommands
          filtersOpen={filtersOpen}
          onToggleFilters={() => setFiltersOpen(!filtersOpen)}
          planning={planning}
          fields={fields}
          gardenChoice={gardenChoice}
          refresh={refresh}
          onOpenSync={onOpenSync}
        />
      )}
      {phoneLayout && (
        <PhoneWorkCommands
          filters={filters}
          fields={
            <>
              {fields}
              {gardenChoice}
            </>
          }
          toolsOpen={toolsOpen}
          onTools={setToolsOpen}
          planning={planning}
          refresh={refresh}
          onOpenSync={onOpenSync}
        />
      )}
      <StatusText alert>{status.error}</StatusText>
      <StatusText>{status.loading ? t('calendar.loading') : ''}</StatusText>
      {work.noneChosen && <p className="text-sm">{t('calendar.chooseAtLeastOne')}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(19rem,2fr)_minmax(0,3fr)]">
        <MonthGrid month={dates.month}>
          <MonthSteps onMonth={dates.showMonth} onToday={() => dates.showDay(work.today)} />
          <MonthDays
            day={day}
            entries={work.monthEntries}
            harvestCounts={work.harvest.counts}
            careCounts={care?.counts}
            onDay={dates.showDay}
          />
          <MonthLegend harvest={work.harvest.counts.size > 0} care={!!care?.counts.size} />
        </MonthGrid>
        <WorkAgenda
          dates={dates}
          entries={work.agendaEntries}
          loading={status.loading}
          failed={!!status.error}
          disabled={status.opening}
          work={work}
        >
          {care && <CareDueSection care={care} headingLevel={3} />}
          <HarvestAgenda harvest={work.harvest} showGarden={work.covered.length > 1} />
          {day && <WorkDayPhotos day={day} work={work} disabled={busy} />}
        </WorkAgenda>
      </div>
    </div>
  );
}
