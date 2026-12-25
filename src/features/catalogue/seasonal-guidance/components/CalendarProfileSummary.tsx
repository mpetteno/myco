import type { CalendarProfile } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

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
      <Disclosure inline className="mt-2" title={t('seasonal.about')}>
        <p>{t('seasonal.aboutHelp')}</p>
      </Disclosure>
    </div>
  );
}
