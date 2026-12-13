import { useI18n } from '../../shared/i18n/I18nProvider';
import type { GardenSaveStatus } from '../gardens/GardenSaveQueue';

export function PlanSaveStatus({ status }: { status: GardenSaveStatus; dirty: boolean; compact?: boolean }) {
  const { t } = useI18n();
  return status.state === 'error' ? (
    <span role="alert" className="text-xs text-red-700 dark:text-red-400">
      {t('editor.saveFailed')}
    </span>
  ) : null;
}
