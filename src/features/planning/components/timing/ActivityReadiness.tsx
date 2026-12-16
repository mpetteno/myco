import type { ActivityReview, Suggestion } from '@/domain/activities/draftActivityPlan';
import { seedbedShortages, needsGroundPreparation, plantingActivity } from '@/domain/activities/draftActivityTiming';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText, mutedText } from '@/shared/ui/classNames';

export function ActivityReadiness({
  review,
  row,
  events,
  today,
  outdoor = false,
}: {
  review: ActivityReview;
  row: Suggestion;
  events?: readonly SeedbedEvent[];
  today: string;
  outdoor?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const shortages = seedbedShortages(row, events, today);
  const prepare = needsGroundPreparation(review, row);
  const activity = plantingActivity(row);
  const outdoorCheck = outdoor && (activity === 'direct_sowing' || activity === 'transplant');
  if (!shortages.length && !prepare && !outdoorCheck) return null;
  return (
    <ul className="space-y-1 text-xs">
      {prepare && <li className={warningText}>{t('planning.prepareGround')}</li>}
      {shortages.map(({ crop: plant, available, needed }) => (
        <li key={plantSelectionKey(plant)} className={warningText}>
          {t('planning.seedbedShortage', {
            plant: display.plant(plant),
            available: available.toLocaleString(locale),
            needed: needed.toLocaleString(locale),
          })}
        </li>
      ))}
      {outdoorCheck && (
        <li className={mutedText}>
          {t(activity === 'transplant' ? 'planning.transplantCheck' : 'planning.outdoorCheck')}
        </li>
      )}
    </ul>
  );
}
