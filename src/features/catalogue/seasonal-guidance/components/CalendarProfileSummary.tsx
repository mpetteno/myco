import type { CalendarProfile } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  profile?: CalendarProfile;
  /** The calendar of the garden's region, if one covers it. */
  regional?: CalendarProfile;
  /** Whether the person chose a profile other than the region's. */
  profileChosen: boolean;
  location?: GardenLocation;
};

export function CalendarProfileSummary({ profile, regional, profileChosen, location }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <div className="rounded-xl bg-green-50 p-4 text-sm text-green-950 dark:bg-green-950 dark:text-green-100">
      <p className="font-semibold">
        {profile
          ? display.field('calendar_profiles', { id: profile.id }, 'name', String(profile.name))
          : t('seasonal.noCalendars')}
      </p>
      <p>{regional && !profileChosen ? location?.displayName : t('seasonal.reference')}</p>
      {!regional && location && <p>{t('seasonal.noCoverage')}</p>}
      <details className="mt-2">
        <summary className="min-h-11 cursor-pointer content-center underline underline-offset-4">
          {t('seasonal.about')}
        </summary>
        <p>{t('seasonal.aboutHelp')}</p>
      </details>
    </div>
  );
}
