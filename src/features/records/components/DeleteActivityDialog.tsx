import type { Activity } from '@/domain/activities/activities';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';
import { formatDay } from '@/shared/units/days';

type Props = {
  activity: Pick<Activity, 'title' | 'areaNumbers' | 'plannedDate' | 'sourceDraftId'>;
  onClose: () => void;
  /** Deletes the activity. A failure is thrown for the dialog to show. */
  onConfirm: () => Promise<unknown>;
};

/** Asks before a planned or cancelled activity is deleted. */
export function DeleteActivityDialog({ activity, onClose, onConfirm }: Props) {
  const { t, locale } = useI18n();
  return (
    <ConfirmSheet
      title={t('activity.delete')}
      actionLabel={t('activity.delete')}
      busyLabel={t('editor.deleting')}
      onConfirm={onConfirm}
      onCancel={onClose}
    >
      <p className="font-medium break-words">
        {withAreaNumbers(activity.title, activity.areaNumbers)} · {formatDay(activity.plannedDate, locale)}
      </p>
      <p className="text-sm">
        {t('activity.deleteHelp')} {activity.sourceDraftId && t('activity.deleteAgain')}
      </p>
    </ConfirmSheet>
  );
}
