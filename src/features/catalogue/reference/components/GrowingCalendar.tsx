import { useRef, useState } from 'react';

import { monthName } from '@/domain/catalogue/calendarMonths';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { CropGuidancePanel } from '@/features/catalogue/plants/components/CropGuidancePanel';
import { useCalendarFilters } from '@/features/catalogue/reference/hooks/useCalendarFilters';
import { useCalendarReference } from '@/features/catalogue/reference/hooks/useCalendarReference';
import type { CalendarOwner, CalendarSection } from '@/features/catalogue/reference/types/growingCalendar';
import {
  calendarActivities,
  calendarOwners,
  plantedCropIds,
} from '@/features/catalogue/reference/utils/growingCalendar';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { CalendarConfiguration } from './CalendarConfiguration';
import { CalendarFilterFields } from './CalendarFilterFields';
import { CalendarOwnerCard } from './CalendarOwnerCard';
import { CalendarProfileSelect } from './CalendarProfileSelect';
import { CalendarProfileSummary } from './CalendarProfileSummary';
import { CalendarSettings } from './CalendarSettings';
import { CalendarViewControls } from './CalendarViewControls';
import { ReferenceLoadState } from './ReferenceLoadState';

type Props = {
  userId: string;
  location?: GardenLocation;
  /** The garden the calendar is shown for; its location is used when none is given. */
  garden?: GardenDocument;
  /** Starts a plan with the given title; the plan buttons are hidden without it. */
  onPlan?: (title: string) => void;
};

export function GrowingCalendar({ userId, location, garden, onPlan }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [configuration, setConfiguration] = useState<CalendarSection>();
  const [profileId, setProfileId] = useState('');
  const [detail, setDetail] = useState<CalendarOwner>();
  const scroll = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const { data, error, reload } = useCalendarReference(userId);
  const filters = useCalendarFilters();
  const contextLocation = location ?? garden?.location;
  if (useChanged([contextLocation?.countryCode, contextLocation?.regionCode])) setProfileId('');
  if (!data) return <ReferenceLoadState error={error} retryLabel={t('translation.retry')} onRetry={reload} />;
  const coverage = data.calendar_coverage.find(
    (row) => row.country_code === contextLocation?.countryCode && row.region_code === contextLocation?.regionCode,
  );
  const profile =
    data.calendar_profiles.find((row) => row.id === (profileId || coverage?.calendar_profile_id)) ??
    data.calendar_profiles[0];
  if (configuration)
    return (
      <CalendarConfiguration
        userId={userId}
        section={configuration}
        onBack={() => {
          setConfiguration(undefined);
          // As after a crop detail: what was saved there shows here; the rows stay on screen.
          reload();
        }}
      />
    );
  if (detail)
    return (
      <CropGuidancePanel
        {...detail}
        userId={userId}
        onBack={() => {
          setDetail(undefined);
          requestAnimationFrame(() => {
            list.current?.scrollIntoView({ block: 'start' });
            const parent = list.current?.closest('[data-page-scroll]');
            if (parent) parent.scrollTop = scroll.current;
          });
          reload();
        }}
      />
    );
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
      {error && (
        <p role="alert">
          {error} {t('seasonal.retryHelp')}
        </p>
      )}
      <CalendarProfileSummary
        profile={profile}
        coverage={coverage}
        profileChosen={!!profileId}
        location={contextLocation}
      />
      {data.calendar_profiles.length > 0 && (!coverage || data.calendar_profiles.length > 1) && (
        <CalendarProfileSelect profiles={data.calendar_profiles} value={profile?.id ?? ''} onChange={setProfileId} />
      )}
      <CalendarViewControls filters={filters} />
      <CalendarFilterFields filters={filters} activities={activities} inGarden={!!garden} />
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
            key={`${owner.cropId}:${owner.cultivarId ?? ''}`}
            owner={owner}
            data={data}
            annual={filters.annual}
            onOpen={open}
            onPlan={onPlan}
          />
        ))}
      </ul>
      <Button variant="secondary" onClick={reload}>
        {t('calendar.refresh')}
      </Button>
      {data.isAdmin && <CalendarSettings onOpen={setConfiguration} />}
    </div>
  );
}
