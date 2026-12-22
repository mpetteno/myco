import { regionalGrowingWindow, plantingActivityLabels } from '@/domain/advice/activityTiming';
import type { PlantingActivity } from '@/domain/advice/activityTiming';
import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { formatDayRange } from '@/shared/units/days';

export type WindowContext = {
  references: ReferenceTablesWithCrops | null;
  location?: GardenLocation;
  date: string;
  broadcast?: boolean;
};

export function CropWindows({
  candidate,
  references,
  location,
  date,
  broadcast,
}: WindowContext & { candidate: PlantingSuggestion }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const directOnly = broadcast || candidate.category === 'green_manure';
  const activities: PlantingActivity[] = directOnly
    ? ['direct_sowing']
    : ['direct_sowing', 'seedbed_sowing', 'transplant'];
  const windows = candidate.crops.flatMap((crop) =>
    activities.flatMap((activity) => {
      const { windows } = regionalGrowingWindow({ references, location }, crop, activity, date);
      return windows[0] ? [{ crop, activity, range: windows[0] }] : [];
    }),
  );
  if (!windows.length)
    return (
      <Hint>{t(candidate.season === 'unavailable' ? 'planning.calendarUnavailable' : 'planning.calendarUnknown')}</Hint>
    );
  return (
    <ul className="space-y-1 text-xs">
      {windows.map(({ crop, activity, range }) => (
        <li key={JSON.stringify([cropSelectionKey(crop), activity])}>
          {candidate.crops.length > 1 && <span>{display.crop(crop)} · </span>}
          <span className="font-medium">{t(plantingActivityLabels[activity])}</span> ·{' '}
          {formatDayRange(range.start, range.end, locale)}
        </li>
      ))}
    </ul>
  );
}
