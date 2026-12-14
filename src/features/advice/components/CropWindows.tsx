import { formatPlanningRange, regionalGrowingWindow, plantingActivityLabels } from '@/domain/advice/activityTiming';
import type { PlantingActivity } from '@/domain/advice/activityTiming';
import type { PlantingSuggestion } from '@/domain/advice/suggestionEngine';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

export type WindowContext = {
  references: ReferenceData | null;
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
  const windows = candidate.plants.flatMap((plant) =>
    activities.flatMap((activity) => {
      const { windows } = regionalGrowingWindow({ references, location }, plant, activity, date);
      return windows[0] ? [{ plant, activity, range: windows[0] }] : [];
    }),
  );
  if (!windows.length)
    return (
      <Hint>{t(candidate.season === 'unavailable' ? 'planning.calendarUnavailable' : 'planning.calendarUnknown')}</Hint>
    );
  return (
    <ul className="space-y-1 text-xs">
      {windows.map(({ plant, activity, range }) => (
        <li key={`${plant.id}:${plant.cultivarId ?? ''}:${activity}`}>
          {candidate.plants.length > 1 && <span>{display.plant(plant)} · </span>}
          <span className="font-medium">{t(plantingActivityLabels[activity])}</span> ·{' '}
          {formatPlanningRange(locale, range)}
        </li>
      ))}
    </ul>
  );
}
