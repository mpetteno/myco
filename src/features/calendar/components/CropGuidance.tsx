import type { CareAdviceRow } from '@/domain/calendar/careDue';
import { formatWindows } from '@/domain/catalogue/calendarMonths';
import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import { cropCalendar, regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { GuidanceList } from '@/features/catalogue/components/GuidanceList';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { growingGuidance, hasGuidance } from '@/features/catalogue/utils/guidanceFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { CareAdviceList } from './CareAdviceList';

type Props = {
  crops: readonly CropSnapshot[];
  /** Absent until the catalogue is read. */
  references: ReferenceTablesWithCrops | undefined;
  location?: GardenLocation;
  advice: readonly CareAdviceRow[];
};

/**
 * The indications of the crops of an area or of a bed, folded: sun, water and feed, the months
 * they are usually harvested in, and the care that is advice alone. Several crops have a line
 * each, opened one by one. Nothing is drawn when there is none.
 */
export function CropGuidance({ crops, references, location, advice }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const said = references ? crops.flatMap((crop) => saidOf(references, { crop, location, locale })) : [];
  if (!said.length && !advice.length) return null;
  return (
    <Disclosure title={t('care.guidance')} className="text-sm">
      {said.map(({ crop, guidance, months }) => {
        const facts = (
          <div className="space-y-1.5">
            <GuidanceList crop={crop} guidance={guidance} keys={growingGuidance} />
            {months && <p>{t('care.harvestMonths', { months })}</p>}
          </div>
        );
        if (crops.length < 2) return <section key={cropSelectionKey(crop)}>{facts}</section>;
        return (
          <Disclosure
            key={cropSelectionKey(crop)}
            inline
            title={display.crop(crop)}
            className="border-b border-stone-200 dark:border-stone-700"
          >
            {facts}
          </Disclosure>
        );
      })}
      <CareAdviceList rows={advice} />
    </Disclosure>
  );
}

// What the catalogue says of a crop that stands in the ground; none when it says nothing.
function saidOf(
  references: ReferenceTablesWithCrops,
  { crop, location, locale }: { crop: CropSnapshot; location: GardenLocation | undefined; locale: string },
) {
  const guidance = effectiveGuidance(references, crop.id, crop.cultivarId);
  const calendar = cropCalendar({ references, profileId: regionalCalendar(references, location)?.id }, crop, [
    'harvest',
  ]);
  const months = formatWindows(calendar.entries.flatMap(calendar.windows), locale);
  return hasGuidance(guidance, growingGuidance) || months ? [{ crop, guidance, months }] : [];
}
