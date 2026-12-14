import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { formatAmount, groundApplication } from '@/domain/layout/groundWork';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';

export function GroundWorkPreview({ task, compact = false }: { task: PlannedTask; compact?: boolean }) {
  const { t, locale } = useI18n();
  const entry = task.groundWork;
  if (!entry) return null;
  const { work, product, total, bounds } = entry;
  const application = groundApplication(work);
  return (
    <div className="space-y-1 text-sm">
      {application && total != null && (
        <>
          <p>
            {product?.name} · {t('ground.planned')} · {formatAmount(total, application.dose.unit, locale)}
          </p>
          {task.actualProductAmount != null && (
            <p>
              {t('ground.actual')} · {formatAmount(task.actualProductAmount, application.dose.unit, locale)}
            </p>
          )}
        </>
      )}
      {task.groundAnchorChanged && <p className={warningText}>{t('ground.anchorChanged')}</p>}
      {!compact && (
        <p>{t('ground.footprint', { width: bounds.widthCm, length: bounds.lengthCm, x: bounds.xCm, y: bounds.yCm })}</p>
      )}
    </div>
  );
}
