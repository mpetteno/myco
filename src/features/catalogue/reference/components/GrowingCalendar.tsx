import { useEffect, useRef, useState } from 'react';

import { areaPlants } from '@/domain/advice/groundHistory';
import { MONTHS_PER_YEAR } from '@/domain/calendar/days';
import { formatWindows, monthInWindow, monthName } from '@/domain/catalogue/calendarMonths';
import { effectiveCalendar } from '@/domain/catalogue/referenceModel';
import type { ReferenceData, ReferenceRow } from '@/domain/catalogue/referenceModel';
import type { CalendarActivity } from '@/domain/catalogue/referenceOptions';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { CropGuidancePanel } from '@/features/catalogue/plants/components/CropGuidancePanel';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { PageBackLabel } from '@/shared/navigation/PageBackLabel';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { outlinedCard } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

import { MonthField } from './MonthField';
import { ReferenceCataloguePanel } from './ReferenceCataloguePanel';

type CalendarSection = 'calendar_profiles' | 'calendar_coverage';

export function GrowingCalendar({
  userId,
  location,
  garden,
  onPlan,
}: {
  userId: string;
  location?: GardenLocation;
  garden?: GardenDocument;
  onPlan?: (title: string) => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [configuration, setConfiguration] = useState<CalendarSection>();
  const [data, setData] = useState<ReferenceData>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [annual, setAnnual] = useState(false);
  const [search, setSearch] = useState('');
  const [activity, setActivity] = useState('');
  const [gardenOnly, setGardenOnly] = useState(false);
  const [profileId, setProfileId] = useState('');
  const [detail, setDetail] = useState<{ cropId: string; cultivarId?: string; name: string }>();
  const scroll = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const contextLocation = location ?? garden?.location;
  if (useChanged([contextLocation?.countryCode, contextLocation?.regionCode])) setProfileId('');
  useEffect(() => {
    let alive = true;
    setError('');
    void loadReferenceData(userId)
      .then((next) => {
        if (alive) setData(next);
      })
      .catch(() => {
        if (alive) setError(t('location.calendarFailed'));
      });
    return () => {
      alive = false;
    };
  }, [userId, attempt, t]);
  if (!data)
    return (
      <div className="space-y-3">
        <p role={error ? 'alert' : 'status'}>{error || t('catalogue.loadingReference')}</p>
        {error && <Button onClick={() => setAttempt(attempt + 1)}>{t('translation.retry')}</Button>}
      </div>
    );
  const coverage = data.calendar_coverage.find(
    (row) => row.country_code === contextLocation?.countryCode && row.region_code === contextLocation?.regionCode,
  );
  const profile =
    data.calendar_profiles.find((row) => row.id === (profileId || coverage?.calendar_profile_id)) ??
    data.calendar_profiles[0];
  if (configuration)
    return <CalendarConfiguration userId={userId} section={configuration} onBack={() => setConfiguration(undefined)} />;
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
          setAttempt(attempt + 1);
        }}
      />
    );
  const planted = new Set<string>();
  for (const bed of garden?.beds ?? [])
    for (const area of areaPlanFromBed(bed).areas) {
      if (area.kind === 'rows') for (const plant of areaPlants(area)) planted.add(plant.id);
      if (area.kind === 'broadcast') {
        if (area.sowing.kind === 'crop') planted.add(area.sowing.plant.id);
        else for (const component of area.sowing.mixture.components) planted.add(component.plant.id);
      }
    }
  const windows = (entry: ReferenceRow) =>
    data.calendar_windows.filter((window) => window.calendar_entry_id === entry.id);
  const active = (entry: ReferenceRow, selected: number) =>
    windows(entry).some((window) => monthInWindow(selected, window.start_month, window.end_month));
  const activities: CalendarActivity[] = ['direct_sowing', 'transplant', 'harvest'];
  if (!garden) activities.unshift('seedbed_sowing');
  const owners = data.plant_types
    .flatMap((crop) => [
      {
        cropId: crop.id,
        cultivarId: undefined as string | undefined,
        name: display.field('plant_types', { id: crop.id }, 'name', String(crop.name)),
      },
      ...data.plant_cultivars
        .filter(
          (cultivar) =>
            cultivar.plant_type_id === crop.id &&
            data.plant_calendar_entries.some((entry) => entry.cultivar_id === cultivar.id),
        )
        .map((cultivar) => ({
          cropId: crop.id,
          cultivarId: cultivar.id as string | undefined,
          name: `${display.field('plant_types', { id: crop.id }, 'name', String(crop.name))} · ${display.field('plant_cultivars', { id: cultivar.id }, 'name', String(cultivar.name))}`,
        })),
    ])
    .filter(
      (owner) =>
        owner.name.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale)) &&
        (!gardenOnly || planted.has(owner.cropId)),
    )
    .map((owner) => ({
      ...owner,
      entries: effectiveCalendar(data, owner.cropId, profile?.id ?? '', owner.cultivarId).filter(
        (entry) => activities.includes(entry.activity) && (!activity || entry.activity === activity),
      ),
    }))
    .map((owner) => ({ ...owner, entries: owner.entries.filter((entry) => annual || active(entry, month)) }))
    .filter((owner) => owner.entries.length)
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  function open(owner: (typeof owners)[number]) {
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
      <div className="rounded-xl bg-green-50 p-4 text-sm text-green-950 dark:bg-green-950 dark:text-green-100">
        <p className="font-semibold">
          {profile
            ? display.field('calendar_profiles', { id: profile.id }, 'name', String(profile.name))
            : t('seasonal.noCalendars')}
        </p>
        <p>{coverage && !profileId ? contextLocation?.displayName : t('seasonal.reference')}</p>
        {!coverage && contextLocation && <p>{t('seasonal.noCoverage')}</p>}
        <details className="mt-2">
          <summary className="min-h-8 cursor-pointer underline underline-offset-4">{t('seasonal.about')}</summary>
          <p>{t('seasonal.aboutHelp')}</p>
        </details>
      </div>
      {data.calendar_profiles.length > 0 && (!coverage || data.calendar_profiles.length > 1) && (
        <SelectField
          id="growing-profile"
          label={t('seasonal.regional')}
          value={profile?.id ?? ''}
          onChange={(event) => setProfileId(event.target.value)}
        >
          {data.calendar_profiles.map((item) => (
            <option key={item.id} value={item.id}>
              {display.field('calendar_profiles', { id: item.id }, 'name', String(item.name))}
            </option>
          ))}
        </SelectField>
      )}
      <div className="grid grid-cols-2 gap-2" aria-label={t('seasonal.view')}>
        <Button variant={annual ? 'secondary' : 'primary'} aria-pressed={!annual} onClick={() => setAnnual(false)}>
          {t('seasonal.monthly')}
        </Button>
        <Button variant={annual ? 'primary' : 'secondary'} aria-pressed={annual} onClick={() => setAnnual(true)}>
          {t('seasonal.annual')}
        </Button>
      </div>
      {!annual && (
        <div className="space-y-3">
          <div className="grid grid-cols-[auto_1fr_auto_auto] items-end gap-2">
            <Button
              variant="secondary"
              aria-label={t('seasonal.previousMonth')}
              onClick={() => setMonth(month === 1 ? MONTHS_PER_YEAR : month - 1)}
            >
              ←
            </Button>
            <MonthField
              id="growing-month"
              label={t('seasonal.month')}
              value={month}
              onChange={(event) => setMonth(Number(event.target.value))}
            />
            <Button
              variant="secondary"
              aria-label={t('seasonal.nextMonth')}
              onClick={() => setMonth((month % MONTHS_PER_YEAR) + 1)}
            >
              →
            </Button>
            <Button variant="secondary" onClick={() => setMonth(new Date().getMonth() + 1)}>
              {t('suggestions.today')}
            </Button>
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          id="growing-search"
          label={t('seasonal.cropSearch')}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <SelectField
          id="growing-activity"
          label={t('timeline.type')}
          value={activity}
          onChange={(event) => setActivity(event.target.value)}
        >
          <option value="">{t('calendar.allActivities')}</option>
          {activities.map((value) => (
            <option key={value} value={value}>
              {referenceText(t, value)}
            </option>
          ))}
        </SelectField>
      </div>
      {garden && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={gardenOnly} onChange={(event) => setGardenOnly(event.target.checked)} />
          {t('seasonal.inGarden')}
        </label>
      )}
      <Hint size="sm" role="status">
        {t(owners.length === 1 ? 'seasonal.singleResult' : 'seasonal.resultCount', {
          count: owners.length.toLocaleString(locale),
        })}{' '}
        · {annual ? t('seasonal.fullYear') : monthName(month, locale, 'long')}
      </Hint>
      {!owners.length && <p>{t('seasonal.noMatching')}</p>}
      <ul className="space-y-4">
        {owners.map((owner) => (
          <li
            key={`${owner.cropId}:${owner.cultivarId ?? ''}`}
            className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900"
          >
            <h3 className="text-lg font-semibold break-words">
              <button
                type="button"
                className="min-h-11 cursor-pointer text-left text-green-800 underline underline-offset-4 dark:text-green-400"
                onClick={() => open(owner)}
              >
                {owner.name}
              </button>
            </h3>
            <ul className="space-y-3">
              {owner.entries.map((entry) => (
                <li key={entry.id} className="space-y-1 border-t border-stone-100 pt-3 dark:border-stone-800">
                  <p className="text-sm font-medium">
                    {referenceText(t, String(entry.activity))} · {referenceText(t, String(entry.planting_method))}
                    {owner.cultivarId && (
                      <span className="ml-2 text-xs text-stone-500">
                        {entry.cultivar_id ? t('seasonal.varietyOverride') : t('seasonal.inherited')}
                      </span>
                    )}
                  </p>
                  <p className="text-sm">{formatWindows(windows(entry), locale) || t('catalogue.noWindows')}</p>
                  {annual && (
                    <div
                      role="img"
                      aria-label={formatWindows(windows(entry), locale) || t('catalogue.noWindows')}
                      className="grid grid-cols-12 gap-0.5"
                    >
                      {Array.from({ length: MONTHS_PER_YEAR }, (_, i) => (
                        <span
                          key={i}
                          title={monthName(i + 1, locale, 'long')}
                          className={`rounded py-2 text-center text-[10px] sm:text-xs ${active(entry, i + 1) ? 'bg-green-200 font-semibold text-green-950 dark:bg-green-800 dark:text-green-50' : 'bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400'}`}
                        >
                          {monthName(i + 1, locale).slice(0, 1)}
                        </span>
                      ))}
                    </div>
                  )}
                  {display.field('plant_calendar_entries', { id: entry.id }, 'notes', String(entry.notes ?? '')) && (
                    <p className="text-sm whitespace-pre-wrap text-stone-600 dark:text-stone-400">
                      {display.field('plant_calendar_entries', { id: entry.id }, 'notes', String(entry.notes ?? ''))}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            <Button variant="secondary" onClick={() => open(owner)}>
              {t('catalogue.viewDetails')}
            </Button>
            {onPlan && (
              <Button variant="secondary" onClick={() => onPlan(t('seasonal.planFor', { name: owner.name }))}>
                {t('seasonal.plan')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button variant="secondary" onClick={() => setAttempt(attempt + 1)}>
        {t('calendar.refresh')}
      </Button>
      {data.isAdmin && (
        <details className={outlinedCard}>
          <summary className="min-h-11 cursor-pointer text-sm font-medium">{t('seasonal.settings')}</summary>
          <div className="space-y-2 pt-2">
            <Button variant="secondary" onClick={() => setConfiguration('calendar_profiles')}>
              {t('translation.calendars')}
            </Button>
            <Button variant="secondary" onClick={() => setConfiguration('calendar_coverage')}>
              {t('seasonal.coverage')}
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}

function CalendarConfiguration({
  userId,
  section,
  onBack,
}: {
  userId: string;
  section: CalendarSection;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const back = useGuardedBack(onBack);
  const inHeader = usePageBackAction({ label: t('calendar.backSeasonal'), onClick: back }, -1);
  const title = section === 'calendar_profiles' ? t('translation.calendars') : t('seasonal.coverage');
  return (
    <div className="space-y-4">
      {!inHeader && <BackButton showLabel label={t('calendar.backSeasonal')} onClick={back} />}
      <h2 className="text-lg font-semibold">{title}</h2>
      <PageBackLabel label={t(section === 'calendar_profiles' ? 'seasonal.backProfiles' : 'seasonal.backCoverage')}>
        <ReferenceCataloguePanel userId={userId} section={section} />
      </PageBackLabel>
    </div>
  );
}
