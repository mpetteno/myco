import type { ActivityReview, ActivityProposal } from '@/domain/activities/activityProposals';
import { seedbedShortages, needsGroundPreparation, plantingActivity } from '@/domain/activities/draftActivityTiming';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText, mutedText } from '@/shared/ui/classNames';

export function ActivityReadiness({
  review,
  proposal: row,
  events,
  today,
  outdoor = false,
}: {
  review: ActivityReview;
  proposal: ActivityProposal;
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
      {shortages.map(({ crop, available, needed }) => (
        <li key={cropSelectionKey(crop)} className={warningText}>
          {t('planning.seedbedShortage', {
            plant: display.crop(crop),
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
