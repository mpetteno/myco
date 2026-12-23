import { useRef, useState } from 'react';

import { monthName } from '@/domain/catalogue/calendarMonths';
import { regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { CalendarProfile } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { AdminCheckAlert } from '@/features/catalogue/components/AdminCheckAlert';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { KeyedCropEditor } from '@/features/catalogue/plants/components/KeyedCropEditor';
import { ReferenceCataloguePanel } from '@/features/catalogue/reference/components/ReferenceCataloguePanel';
import { useCalendarReference } from '@/features/catalogue/seasonal-guidance/hooks/useCalendarReference';
import type {
  SeasonalFilterValues,
  CalendarOwner,
  CalendarSection,
} from '@/features/catalogue/seasonal-guidance/types/seasonalGuidance';
import {
  offeredActivities,
  calendarOwners,
  plantedCropIds,
} from '@/features/catalogue/seasonal-guidance/utils/calendarOwners';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { PageBack } from '@/shared/navigation/PageBack';
import { PageBackLabel } from '@/shared/navigation/PageBackLabel';
import { Button } from '@/shared/ui/Button';
import { outlinedCard } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { CalendarOwnerCard } from './CalendarOwnerCard';
import { CalendarProfileSummary } from './CalendarProfileSummary';
import { CalendarViewControls } from './CalendarViewControls';
import { SeasonalFilterFields } from './SeasonalFilterFields';

type Props = {
  /** The garden the calendar is shown for; its location picks the calendar. */
  garden?: GardenDocument;
  /** Starts a plan with the given title; the plan buttons are hidden without it. */
  onPlan?: (title: string) => void;
};

/**
 * The seasonal guidance: the crops and cultivars with work in the month or the year shown, by the
 * calendar of the garden's region or the one chosen, filtered by name, activity and the garden's
 * crops. A crop opens its guidance; an administrator opens the calendars and their coverage.
 */
export function SeasonalGuidance({ garden, onPlan }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [openSection, setOpenSection] = useState<CalendarSection>();
  const [profileId, setProfileId] = useState('');
  const [openOwner, setOpenOwner] = useState<CalendarOwner>();
  const [filters, setFilters] = useState(currentMonth);
  const listScrollTop = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const { references, isAdmin, error, reload, refresh } = useCalendarReference();
  const contextLocation = garden?.location;
  if (useChanged([contextLocation?.countryCode, contextLocation?.regionCode])) setProfileId('');
  if (!references) return <CatalogueLoadState loading="catalogue.loadingReference" error={error} onRetry={reload} />;
  const regional = regionalCalendar(references, contextLocation);
  const profile =
    references.calendar_profiles.find((row) => row.id === (profileId || regional?.id)) ??
    references.calendar_profiles[0];
  if (openSection) return <CalendarConfiguration section={openSection} onBack={() => setOpenSection(undefined)} />;
  if (openOwner)
    return (
      <KeyedCropEditor
        {...openOwner}
        onBack={() => {
          setOpenOwner(undefined);
          requestAnimationFrame(() => {
            listRef.current?.scrollIntoView({ block: 'start' });
            const parent = listRef.current?.closest('[data-page-scroll]');
            if (parent) parent.scrollTop = listScrollTop.current;
          });
        }}
      />
    );
  const changeFilters = (change: Partial<SeasonalFilterValues>) => setFilters((current) => ({ ...current, ...change }));
  const activities = offeredActivities(!!garden);
  const owners = calendarOwners({
    references,
    display,
    locale,
    profileId: profile?.id ?? '',
    activities,
    planted: plantedCropIds(garden),
    filters,
  });
  function open(owner: CalendarOwner) {
    listScrollTop.current = listRef.current?.closest('[data-page-scroll]')?.scrollTop ?? 0;
    setOpenOwner(owner);
  }
  return (
    <div ref={listRef} className="space-y-5">
      <ErrorText role="alert">{refresh.error && t('seasonal.refreshFailed')}</ErrorText>
      <AdminCheckAlert />
      <CalendarProfileSummary
        profile={profile}
        regional={regional}
        profileChosen={!!profileId && profileId !== regional?.id}
        location={contextLocation}
      />
      {references.calendar_profiles.length > 0 && (!regional || references.calendar_profiles.length > 1) && (
        <ProfileSelect profiles={references.calendar_profiles} value={profile?.id ?? ''} onChange={setProfileId} />
      )}
      <CalendarViewControls filters={filters} onChange={changeFilters} />
      <SeasonalFilterFields filters={filters} onChange={changeFilters} activities={activities} inGarden={!!garden} />
      <Hint size="sm" role="status">
        {t('seasonal.resultCount', {
          count: owners.length,
        })}{' '}
        · {filters.annual ? t('seasonal.fullYear') : monthName(filters.month, locale, 'long')}
      </Hint>
      {!owners.length && <p>{t('seasonal.noMatching')}</p>}
      <ul className="space-y-4">
        {owners.map((owner) => (
          <CalendarOwnerCard
            key={cropSelectionKey({ id: owner.cropId, cultivarId: owner.cultivarId })}
            owner={owner}
            references={references}
            annual={filters.annual}
            onOpen={open}
            onPlan={onPlan}
          />
        ))}
      </ul>
      <Button variant="secondary" disabled={refresh.running} onClick={refresh.run}>
        {t('seasonal.refresh')}
      </Button>
      {isAdmin && <CalendarSettings onOpen={setOpenSection} />}
    </div>
  );
}

// The filters a calendar opens with: the current month, nothing else chosen.
function currentMonth(): SeasonalFilterValues {
  return { month: new Date().getMonth() + 1, annual: false, search: '', activity: '', gardenOnly: false };
}

// The calendar shown instead of the region's: one of the profiles, by its name.
function ProfileSelect(props: { profiles: readonly CalendarProfile[]; value: string; onChange: (id: string) => void }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const nameOf = (item: CalendarProfile) => display.field('calendar_profiles', { id: item.id }, 'name', item.name);
  return (
    <SelectField
      id="growing-profile"
      label={t('seasonal.regional')}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value)}
    >
      {inTextOrder(props.profiles, nameOf, locale).map((item) => (
        <option key={item.id} value={item.id}>
          {nameOf(item)}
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
          {t('catalogue.calendarProfiles')}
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
  const profiles = section === 'calendar_profiles';
  return (
    <div className="space-y-4">
      <PageBack label={t('calendar.backSeasonal')} onBack={onBack} priority={-1} />
      <h2 className="text-lg font-semibold">{t(profiles ? 'catalogue.calendarProfiles' : 'seasonal.coverage')}</h2>
      <PageBackLabel label={t(profiles ? 'seasonal.backProfiles' : 'seasonal.backCoverage')}>
        <ReferenceCataloguePanel section={section} />
      </PageBackLabel>
    </div>
  );
}
