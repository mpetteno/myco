import type { WorkEntry } from '@/domain/activities/workModel';
import { parseDay } from '@/domain/records/gardenHistory';
import { emptyFilters } from '@/features/actual-state/hooks/useCalendarFilters';
import type { CalendarFilters } from '@/features/actual-state/hooks/useCalendarFilters';
import { calendarIconButton } from '@/features/actual-state/utils/calendarClasses';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { FilterSheet } from '@/shared/ui/FilterSheet';
import { Hint } from '@/shared/ui/Hint';

import { AgendaEntry } from './AgendaEntry';
import { CalendarFilterFields } from './CalendarFilterFields';

// The activity open in Actual state, if it is on this day.
type AgendaSelection = {
  entry?: WorkEntry;
  /** Whether its plant outcome is shown above, with its notes. */
  outcomeShown: boolean;
};

// The beds with work, by id, offered unless the calendar is limited to one bed.
type AgendaBeds = { choices: ReadonlyMap<string, string>; bedId?: string };

type Props = {
  day: string;
  /** The day's activities, filtered. */
  entries: readonly WorkEntry[];
  selection: AgendaSelection;
  filters: CalendarFilters;
  beds: AgendaBeds;
  busy: boolean;
  onEntry: (entry: WorkEntry) => void;
};

/** The activities of the day, with the filters that narrow them. */
export function CalendarAgenda({ day, entries, selection, filters, beds, busy, onEntry }: Props) {
  const { t, locale } = useI18n();
  const { choices: bedChoices, bedId } = beds;
  const selected = selection.entry;
  const phone = usePhoneLayout();
  const { filtersOpen, setFiltersOpen, staged, setStaged } = filters;
  const { status, activity, bed } = filters.filters;
  const filterCount = Number(!!status) + Number(!!activity) + Number(!bedId && !!bed);
  const agendaDate = parseDay(day)?.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <section
      aria-label={t('workspace.agenda')}
      className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-stone-700 dark:bg-stone-950"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{t('workspace.agenda')}</h3>
          <Hint>{agendaDate}</Hint>
        </div>
        <button
          type="button"
          className={calendarIconButton}
          aria-haspopup={phone ? 'dialog' : undefined}
          aria-expanded={phone ? undefined : filtersOpen}
          onClick={() => (phone ? setStaged(filters.filters) : setFiltersOpen(!filtersOpen))}
        >
          {phone && filterCount ? t('phone.activeFilters', { count: filterCount }) : t('workspace.filters')}
        </button>
      </div>
      {!phone && filtersOpen && (
        <div className="grid grid-cols-2 gap-2">
          <CalendarFilterFields
            values={filters.filters}
            bedChoices={bedChoices}
            bedId={bedId}
            onChange={filters.setFilters}
          />
        </div>
      )}
      {phone && staged && (
        <FilterSheet
          onClose={() => setStaged(undefined)}
          onClear={() => setStaged(emptyFilters)}
          onApply={() => {
            filters.setFilters(staged);
            setStaged(undefined);
          }}
        >
          <CalendarFilterFields values={staged} bedChoices={bedChoices} bedId={bedId} onChange={setStaged} />
        </FilterSheet>
      )}
      {entries.length ? (
        <ol className="space-y-2">
          {entries.map((entry) => (
            <AgendaEntry
              key={entry.id}
              entry={entry}
              selected={entry === selected}
              hideNotes={entry === selected && selection.outcomeShown}
              busy={busy}
              onEntry={onEntry}
            />
          ))}
        </ol>
      ) : (
        <Hint size="sm">{t('timeline.empty')}</Hint>
      )}
    </section>
  );
}
