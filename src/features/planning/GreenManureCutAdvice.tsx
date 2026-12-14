import type { GreenManureProfile } from '@/domain/activities/greenManurePlan';
import { greenManureCutWindow, greenManureCutHelp } from '@/domain/activities/greenManurePlan';
import { formatPlanningRange, formatPlanningDay } from '@/domain/advice/activityTiming';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { warningText } from '@/shared/ui/classNames';

export function GreenManureCutAdvice({
  profile,
  sowingDate,
  cutDate,
  nextCropDate,
  onUseDate,
}: {
  profile: GreenManureProfile;
  sowingDate: string;
  cutDate: string;
  nextCropDate?: string;
  onUseDate?: (date: string) => void;
}) {
  const { t, locale } = useI18n();
  const window = greenManureCutWindow(profile, sowingDate);
  return (
    <div className="space-y-2 text-sm">
      {window && <p>{t('greenManure.cutWindow', { range: formatPlanningRange(locale, window) })}</p>}
      <p>{t(greenManureCutHelp[profile])}</p>
      {window && onUseDate && (
        <div className="inline-block">
          <Button type="button" variant="secondary" onClick={() => onUseDate(window.start)}>
            {t('planning.useSuggestedDate', { date: formatPlanningDay(locale, window.start) })}
          </Button>
        </div>
      )}
      {cutDate && nextCropDate && nextCropDate < cutDate && (
        <p role="status" className={warningText}>
          {t('greenManure.nextCropConflict')}
        </p>
      )}
    </div>
  );
}
