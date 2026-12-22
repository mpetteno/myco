import type { GreenManureProfile } from '@/domain/activities/greenManurePlan';
import { greenManureCutWindow, greenManureCutHelp } from '@/domain/activities/greenManurePlan';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { warningText } from '@/shared/ui/classNames';
import { formatDay, formatDayRange } from '@/shared/units/days';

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
  const cutWindow = greenManureCutWindow(profile, sowingDate);
  return (
    <div className="space-y-2 text-sm">
      {cutWindow && (
        <p>{t('greenManure.cutWindow', { range: formatDayRange(cutWindow.start, cutWindow.end, locale) })}</p>
      )}
      <p>{t(greenManureCutHelp[profile])}</p>
      {cutWindow && onUseDate && (
        <div className="inline-block">
          <Button type="button" variant="secondary" onClick={() => onUseDate(cutWindow.start)}>
            {t('planning.useSuggestedDate', { date: formatDay(cutWindow.start, locale) })}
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
