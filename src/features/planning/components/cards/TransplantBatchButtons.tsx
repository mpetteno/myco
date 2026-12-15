import type { TransplantDay, TransplantDayActions } from '@/features/planning/types/transplantDays';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  activeScheduled?: TransplantDay;
  activeDraft?: TransplantDay;
  /** Turns off the buttons that save: the positions are not valid, or saving is not possible now. */
  disabled: boolean;
  actions: Pick<TransplantDayActions, 'onSave' | 'onCancelEdit' | 'onSchedule' | 'onRecord' | 'onClear'>;
};

/** Save or cancel a changed scheduled transplant; schedule, record or clear the day's draft. */
export function TransplantBatchButtons({ activeScheduled, activeDraft, disabled, actions }: Props) {
  const { t } = useI18n();
  if (activeScheduled)
    return (
      <div className="flex flex-wrap gap-2">
        <Button type="button" width="auto" disabled={disabled} onClick={() => actions.onSave(activeScheduled.id)}>
          {t('timeline.saveTransplantDate')}
        </Button>
        <Button type="button" width="auto" variant="secondary" onClick={() => actions.onCancelEdit(activeScheduled.id)}>
          {t('timeline.cancel')}
        </Button>
      </div>
    );
  if (!activeDraft) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" width="auto" disabled={disabled} onClick={() => actions.onSchedule(activeDraft.id)}>
        {t('timeline.scheduleOne')}
      </Button>
      <Button
        type="button"
        width="auto"
        variant="secondary"
        disabled={disabled}
        onClick={() => actions.onRecord(activeDraft)}
      >
        {t('timeline.done')}
      </Button>
      <Button type="button" width="auto" variant="secondary" onClick={() => actions.onClear(activeDraft.id)}>
        {t('timeline.clearTransplantDate')}
      </Button>
    </div>
  );
}
