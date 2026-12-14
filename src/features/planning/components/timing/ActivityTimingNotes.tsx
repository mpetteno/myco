import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { moonPreferenceLabels } from '@/domain/catalogue/catalogue';
import type { SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

export function ActivityTimingNotes({
  timing,
  activity,
  showMoonNote = true,
}: {
  timing: ActivityTiming;
  activity?: SeedbedPlanType;
  showMoonNote?: boolean;
}) {
  const { t } = useI18n();
  const lunarMessage =
    timing.lunar === 'preferred' && timing.preference
      ? t('planning.moonPreferred', { phase: t(moonPreferenceLabels[timing.preference]) })
      : timing.lunar === 'conflict'
        ? t('planning.moonConflict')
        : timing.lunar === 'noMatch'
          ? t('planning.moonNoMatch')
          : timing.lunar === 'unavailable'
            ? t('planning.moonUnavailable')
            : '';
  return (
    <>
      {timing.issue === 'noReadinessOverlap' && (
        <p className="text-sm text-amber-800 dark:text-amber-300">
          {t(activity === 'seedbed_sowing' ? 'planning.sowingNoOverlap' : 'planning.transplantNoOverlap')}
        </p>
      )}
      {showMoonNote && lunarMessage && <Hint>{lunarMessage}</Hint>}
    </>
  );
}
