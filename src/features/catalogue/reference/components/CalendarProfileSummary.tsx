import type { CalendarCoverage, CalendarProfile } from '@/domain/catalogue/referenceModel';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  profile?: CalendarProfile;
  /** The coverage of the garden's region, if a calendar covers it. */
  coverage?: CalendarCoverage;
  /** Whether the person chose a profile other than the region's. */
  profileChosen: boolean;
  location?: GardenLocation;
};

export function CalendarProfileSummary({ profile, coverage, profileChosen, location }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <div className="rounded-xl bg-green-50 p-4 text-sm text-green-950 dark:bg-green-950 dark:text-green-100">
      <p className="font-semibold">
        {profile
          ? display.field('calendar_profiles', { id: profile.id }, 'name', String(profile.name))
          : t('seasonal.noCalendars')}
      </p>
      <p>{coverage && !profileChosen ? location?.displayName : t('seasonal.reference')}</p>
      {!coverage && location && <p>{t('seasonal.noCoverage')}</p>}
      <details className="mt-2">
        <summary className="min-h-8 cursor-pointer underline underline-offset-4">{t('seasonal.about')}</summary>
        <p>{t('seasonal.aboutHelp')}</p>
      </details>
    </div>
  );
}
