import { useRef, useState } from 'react';

import { monthName } from '@/domain/catalogue/calendarMonths';
import { regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { CalendarProfile } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { AdminCheckAlert } from '@/features/catalogue/components/AdminCheckAlert';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { useCalendarReference } from '@/features/catalogue/growing-calendar/hooks/useCalendarReference';
import type {
  CalendarFilterValues,
  CalendarOwner,
  CalendarSection,
} from '@/features/catalogue/growing-calendar/types/growingCalendar';
import {
  calendarActivities,
  calendarOwners,
  plantedCropIds,
} from '@/features/catalogue/growing-calendar/utils/growingCalendar';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { CropGuidancePanel } from '@/features/catalogue/plants/components/CropGuidancePanel';
import { ReferenceCataloguePanel } from '@/features/catalogue/reference/components/ReferenceCataloguePanel';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { PageBackLabel } from '@/shared/navigation/PageBackLabel';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { outlinedCard } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { CalendarFilterFields } from './CalendarFilterFields';
import { CalendarOwnerCard } from './CalendarOwnerCard';
import { CalendarProfileSummary } from './CalendarProfileSummary';
import { CalendarViewControls } from './CalendarViewControls';

type Props = {
  /** The garden the calendar is shown for; its location picks the calendar. */
  garden?: GardenDocument;
  /** Starts a plan with the given title; the plan buttons are hidden without it. */
  onPlan?: (title: string) => void;
};

/**
 * The growing calendar: the crops and varieties with work in the month or the year shown, by the
 * calendar of the garden's region or the one chosen, filtered by name, activity and the garden's
 * crops. A crop opens its guidance; an administrator opens the calendars and their coverage.
 */
export function GrowingCalendar({ garden, onPlan }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [configuration, setConfiguration] = useState<CalendarSection>();
  const [profileId, setProfileId] = useState('');
  const [detail, setDetail] = useState<CalendarOwner>();
  const [filters, setFilters] = useState(currentMonth);
  const scroll = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const { data, isAdmin, error, reload, refresh } = useCalendarReference();
  const contextLocation = garden?.location;
  if (useChanged([contextLocation?.countryCode, contextLocation?.regionCode])) setProfileId('');
  if (!data) return <CatalogueLoadState loading="catalogue.loadingReference" error={error} onRetry={reload} />;
  const regional = regionalCalendar(data, contextLocation);
  const profile =
    data.calendar_profiles.find((row) => row.id === (profileId || regional?.id)) ?? data.calendar_profiles[0];
  if (configuration)
    return <CalendarConfiguration section={configuration} onBack={() => setConfiguration(undefined)} />;
  if (detail)
    return (
      <CropGuidancePanel
        {...detail}
        onBack={() => {
          setDetail(undefined);
          requestAnimationFrame(() => {
            list.current?.scrollIntoView({ block: 'start' });
            const parent = list.current?.closest('[data-page-scroll]');
            if (parent) parent.scrollTop = scroll.current;
          });
        }}
      />
    );
  const changeFilters = (change: Partial<CalendarFilterValues>) => setFilters((current) => ({ ...current, ...change }));
  const activities = calendarActivities(!!garden);
  const owners = calendarOwners({
    data,
    display,
    locale,
    profileId: profile?.id ?? '',
    activities,
    planted: plantedCropIds(garden),
    filters,
  });
  function open(owner: CalendarOwner) {
    scroll.current = list.current?.closest('[data-page-scroll]')?.scrollTop ?? 0;
    setDetail(owner);
  }
  return (
    <div ref={list} className="space-y-5">
      <ErrorText role="alert">{refresh.error && t('seasonal.refreshFailed')}</ErrorText>
      <AdminCheckAlert />
      <CalendarProfileSummary
        profile={profile}
        regional={regional}
        profileChosen={!!profileId}
        location={contextLocation}
      />
      {data.calendar_profiles.length > 0 && (!regional || data.calendar_profiles.length > 1) && (
        <ProfileSelect profiles={data.calendar_profiles} value={profile?.id ?? ''} onChange={setProfileId} />
      )}
      <CalendarViewControls filters={filters} onChange={changeFilters} />
      <CalendarFilterFields filters={filters} onChange={changeFilters} activities={activities} inGarden={!!garden} />
      <Hint size="sm" role="status">
        {t(owners.length === 1 ? 'seasonal.singleResult' : 'seasonal.resultCount', {
          count: owners.length.toLocaleString(locale),
        })}{' '}
        · {filters.annual ? t('seasonal.fullYear') : monthName(filters.month, locale, 'long')}
      </Hint>
      {!owners.length && <p>{t('seasonal.noMatching')}</p>}
      <ul className="space-y-4">
        {owners.map((owner) => (
          <CalendarOwnerCard
            key={plantSelectionKey({ id: owner.cropId, cultivarId: owner.cultivarId })}
            owner={owner}
            data={data}
            annual={filters.annual}
            onOpen={open}
            onPlan={onPlan}
          />
        ))}
      </ul>
      <Button variant="secondary" disabled={refresh.running} onClick={refresh.run}>
        {t('calendar.refresh')}
      </Button>
      {isAdmin && <CalendarSettings onOpen={setConfiguration} />}
    </div>
  );
}

// The filters a calendar opens with: the current month, nothing else chosen.
function currentMonth(): CalendarFilterValues {
  return { month: new Date().getMonth() + 1, annual: false, search: '', activity: '', gardenOnly: false };
}

// The calendar shown instead of the region's: one of the profiles, by its name.
function ProfileSelect(props: { profiles: readonly CalendarProfile[]; value: string; onChange: (id: string) => void }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <SelectField
      id="growing-profile"
      label={t('seasonal.regional')}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value)}
    >
      {props.profiles.map((item) => (
        <option key={item.id} value={item.id}>
          {display.field('calendar_profiles', { id: item.id }, 'name', String(item.name))}
        </option>
      ))}
    </SelectField>
  );
}

// An administrator's way to the calendars and their coverage.
function CalendarSettings({ onOpen }: { onOpen: (section: CalendarSection) => void }) {
  const { t } = useI18n();
  return (
    <details className={outlinedCard}>
      <summary className="min-h-11 cursor-pointer text-sm font-medium">{t('seasonal.settings')}</summary>
      <div className="space-y-2 pt-2">
        <Button variant="secondary" onClick={() => onOpen('calendar_profiles')}>
          {t('translation.calendars')}
        </Button>
        <Button variant="secondary" onClick={() => onOpen('calendar_coverage')}>
          {t('seasonal.coverage')}
        </Button>
      </div>
    </details>
  );
}

// The calendars or their coverage in the reference editor, with Back to the calendar.
function CalendarConfiguration({ section, onBack }: { section: CalendarSection; onBack: () => void }) {
  const { t } = useI18n();
  const back = useGuardedBack(onBack);
  const inHeader = usePageBackAction({ label: t('calendar.backSeasonal'), onClick: back }, -1);
  const profiles = section === 'calendar_profiles';
  return (
    <div className="space-y-4">
      {!inHeader && <BackButton showLabel label={t('calendar.backSeasonal')} onClick={back} />}
      <h2 className="text-lg font-semibold">{t(profiles ? 'translation.calendars' : 'seasonal.coverage')}</h2>
      <PageBackLabel label={t(profiles ? 'seasonal.backProfiles' : 'seasonal.backCoverage')}>
        <ReferenceCataloguePanel section={section} />
      </PageBackLabel>
    </div>
  );
}
