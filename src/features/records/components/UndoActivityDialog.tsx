import type { Activity } from '@/domain/activities/activities';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { useWorkPhotos } from '@/features/records/hooks/useWorkPhotos';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';
import { formatDay } from '@/shared/units/days';

type Props = {
  activity: Pick<
    Activity,
    'id' | 'gardenId' | 'title' | 'areaNumbers' | 'activityType' | 'plannedDate' | 'completedDate' | 'completedNotes'
  >;
  onClose: () => void;
  /** Undoes the activity, and reads the garden's photos again. A failure is thrown for the dialog to show. */
  onConfirm: () => Promise<unknown>;
};

/** Asks before a completed activity is undone, and says what goes with it. */
export function UndoActivityDialog({ activity, onClose, onConfirm }: Props) {
  const { t, locale } = useI18n();
  const photos = useWorkPhotos(activity.gardenId, { kind: 'activity', id: activity.id });
  const { activityType } = activity;
  // Seedlings lost or discarded were never planned, so there is nothing to do again.
  const again = activityType !== 'seedbed_loss' && activityType !== 'seedbed_discard';
  return (
    <ConfirmSheet
      title={t('activity.undo')}
      actionLabel={t('activity.undo')}
      cancelLabel={t('activity.undoKeep')}
      onConfirm={onConfirm}
      onCancel={onClose}
    >
      <p className="font-medium break-words">
        {withAreaNumbers(activity.title, activity.areaNumbers)} ·{' '}
        {formatDay(activity.completedDate ?? activity.plannedDate, locale)}
      </p>
      <p className="text-sm">
        {t('activity.undoHelp')} {again && t('activity.undoAgain')}
      </p>
      {(photos.paths.length > 0 || activity.completedNotes) && (
        <p className={`text-sm ${warningText}`}>
          {photos.paths.length > 0 && t('activity.undoPhotos', { count: photos.paths.length })}{' '}
          {activity.completedNotes && t('activity.undoNotes')}
        </p>
      )}
    </ConfirmSheet>
  );
}
