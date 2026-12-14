import type { PlanDraftScreen } from '@/features/planning/hooks/usePlanDraftController';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

/** The buttons under a plan draft. Scheduling submits the form; `onSeedbed` opens the seedbed planning. */
export function PlanDraftActions({ screen, onSeedbed }: { screen: PlanDraftScreen; onSeedbed: () => void }) {
  const { t } = useI18n();
  const { disabled, hasRemovals, needsDraftSave } = screen;
  return (
    <div data-phone-form-actions className="flex flex-wrap gap-2">
      {!screen.activityFocus && (
        <Button type="button" variant="secondary" disabled={disabled} onClick={screen.addActivity}>
          {t('timeline.activityAdd')}
        </Button>
      )}
      {(screen.edited || screen.seedbedEdited) && !hasRemovals && (
        <Button type="button" variant="secondary" disabled={disabled} onClick={() => void screen.savePlan()}>
          {t('timeline.saveDraftChanges')}
        </Button>
      )}
      <Button
        type="submit"
        disabled={!screen.scheduleRows.length || disabled || needsDraftSave || screen.unsavedCalendarEdit}
      >
        {t('timeline.activitySchedule')}
      </Button>
      <Button type="button" variant="secondary" disabled={disabled} onClick={onSeedbed}>
        {t('timeline.seedbedPlanning')}
      </Button>
      <Button type="button" variant="danger" disabled={screen.pending} onClick={screen.onClose}>
        {t('timeline.cancel')}
      </Button>
    </div>
  );
}
