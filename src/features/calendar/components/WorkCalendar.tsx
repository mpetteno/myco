import { useMemo, useState } from 'react';

import { combineWork, filterWork } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { useCalendarRange } from '@/features/calendar/hooks/useCalendarRange';
import { useHarvestCalendar } from '@/features/calendar/hooks/useHarvestCalendar';
import { useOpenEntry } from '@/features/calendar/hooks/useOpenEntry';
import { useWorkFilters } from '@/features/calendar/hooks/useWorkFilters';
import { useWorkLoad } from '@/features/calendar/hooks/useWorkLoad';
import type { TimelineWorkCalendar } from '@/features/calendar/types/workCalendar';
import { scopeGardenIds } from '@/features/calendar/utils/workScope';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

import { DesktopWorkCommands } from './DesktopWorkCommands';
import { GardenChoice } from './GardenChoice';
import { MonthDays } from './MonthDays';
import { MonthLegend } from './MonthLegend';
import { MonthSteps } from './MonthSteps';
import { PhoneWorkCommands } from './PhoneWorkCommands';
import { WorkAgenda } from './WorkAgenda';
import { WorkFilterFields } from './WorkFilterFields';
import { WorkMonthGrid } from './WorkMonthGrid';

type Props = {
  garden: SavedGarden;
  visible: boolean;
  planRequest?: { title: string; revision: number };
  onOpenSync?: () => void;
  timeline: TimelineWorkCalendar;
};

export function WorkCalendar({ garden, visible, planRequest, onOpenSync, timeline }: Props) {
  const { t } = useI18n();
  const userId = useSignedInUser().id;
  const phone = usePhoneLayout();
  const range = useCalendarRange(timeline.initialDay);
  const filters = useWorkFilters(garden.id, (status) => range.statusChanged(status));
  const { scope, selected, bed, status, activity } = filters.current;
  const today = useToday();
  const work = useWorkLoad({
    garden,
    visible,
    scope,
    selectedKey: selected.join(','),
    timeline,
    plan: { request: planRequest, onPlan: (title) => timeline.onPlan(range.day || today, title) },
  });
  const { gardens, data, loading } = work;
  const { opening, open } = useOpenEntry(timeline, work.setError);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const ids = scopeGardenIds(scope, { all: gardens.map((item) => item.id), selected, current: garden.id });
  const scopedGardens = useMemo(
    () =>
      gardens.filter(
        (item) => scope === 'all' || (scope === 'selected' ? selected.includes(item.id) : item.id === garden.id),
      ),
    [gardens, scope, selected, garden.id],
  );
  const { month, day, allDates } = range;
  const entries = combineWork(data.tasks, data.events, today);
  const baseFilters = { gardenIds: ids, bed, status, activity, month, day: '', allDates: true };
  const filtered = filterWork(entries, { ...baseFilters, day, allDates }).sort((a, b) => b.date.localeCompare(a.date));
  const harvest = useHarvestCalendar({
    userId,
    visible: visible && !loading && !!data.loaded,
    gardens: scopedGardens,
    events: data.events,
    month,
    day,
    today,
    bedKey: bed,
  });
  const bedChoices = new Map(
    entries
      .filter((entry) => entry.bedId && ids.includes(entry.gardenId))
      .map((entry) => [
        `${entry.gardenId}:${entry.bedId}`,
        {
          gardenId: entry.gardenId,
          name: entry.bedName ?? garden.beds.find((item) => item.id === entry.bedId)?.name ?? t('calendar.recordedBed'),
        },
      ]),
  );
  for (const [key, location] of harvest.beds) bedChoices.set(key, location);
  const gardenName = (id: string) =>
    id === garden.id ? garden.name : (gardens.find((item) => item.id === id)?.name ?? t('calendar.missingGarden'));
  const refresh = { disabled: loading || opening, onRefresh: work.refresh };
  const planning = (
    <Button
      disabled={loading || opening}
      onClick={() => {
        setToolsOpen(false);
        timeline.onPlan(day || today);
      }}
    >
      {t('calendar.plan')}
    </Button>
  );
  const fields = (
    <WorkFilterFields
      values={filters.values}
      beds={bedChoices}
      gardenName={gardenName}
      phone={phone}
      onChange={filters.change}
    />
  );
  const gardenChoice = <GardenChoice gardens={gardens} values={filters.values} onChange={filters.change} />;
  return (
    <div className="space-y-4">
      {!phone && (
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
      {phone && (
        <PhoneWorkCommands
          filters={filters}
          tools={{ open: toolsOpen, onOpen: setToolsOpen }}
          content={{ planning, fields, gardenChoice }}
          refresh={refresh}
          onOpenSync={onOpenSync}
        />
      )}
      {work.error && <ErrorText role="alert">{work.error}</ErrorText>}
      {loading && (
        <p role="status" className="text-sm">
          {t('calendar.loading')}
        </p>
      )}
      {!ids.length && <p className="text-sm">{t('calendar.chooseAtLeastOne')}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(19rem,2fr)_minmax(0,3fr)]">
        <WorkMonthGrid month={month}>
          <MonthSteps onMonth={range.showMonth} onToday={() => range.showDay(today)} />
          <MonthDays
            day={day}
            entries={filterWork(entries, baseFilters)}
            harvestCounts={harvest.counts}
            onDay={range.showDay}
          />
          <MonthLegend harvest={harvest.counts.size > 0} />
        </WorkMonthGrid>
        <WorkAgenda
          range={range}
          entries={filtered}
          status={{ loading, error: work.error, disabled: opening }}
          harvest={harvest}
          showGarden={scopedGardens.length > 1}
          gardenName={gardenName}
          onOpen={(entry) => void open(entry)}
        />
      </div>
    </div>
  );
}
