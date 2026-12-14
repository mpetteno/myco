import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { moonPreferenceLabels } from '@/domain/catalogue/catalogue';
import type { SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import type { Translator } from '@/shared/i18n/i18n';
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
  const lunarMessage = moonMessage(timing, t);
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

// What the moon phase means for the suggested day; empty when there is nothing to say.
function moonMessage(timing: ActivityTiming, t: Translator): string {
  if (timing.lunar === 'preferred' && timing.preference)
    return t('planning.moonPreferred', { phase: t(moonPreferenceLabels[timing.preference]) });
  if (timing.lunar === 'conflict') return t('planning.moonConflict');
  if (timing.lunar === 'noMatch') return t('planning.moonNoMatch');
  if (timing.lunar === 'unavailable') return t('planning.moonUnavailable');
  return '';
}
