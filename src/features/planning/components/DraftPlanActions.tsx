import type { PlanActionsPart } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';

/** The buttons under a plan draft. `onSeedbed` opens the seedbed planning. */
export function DraftPlanActions({ actions, onSeedbed }: { actions: PlanActionsPart; onSeedbed: () => void }) {
  const { t } = useI18n();
  const { disabled, hasRemovals, needsDraftSave } = actions;
  // Cancel leaves like Back to draft: with unsaved changes it asks first.
  const cancel = useGuardedBack(actions.onClose);
  return (
    <div data-phone-form-actions className="flex flex-wrap gap-2">
      {!actions.activityFocus && (
        <Button type="button" variant="secondary" disabled={disabled} onClick={actions.addActivity}>
          {t('timeline.activityAdd')}
        </Button>
      )}
      {(actions.edited || actions.seedbedEdited) && !hasRemovals && (
        <Button type="button" variant="secondary" disabled={disabled} onClick={() => void actions.savePlan()}>
          {t('timeline.saveDraftChanges')}
        </Button>
      )}
      <Button
        type="button"
        disabled={!actions.scheduleRows.length || disabled || needsDraftSave || actions.unsavedCalendarEdit}
        onClick={() => void actions.schedule(actions.scheduleRows, { close: true })}
      >
        {t('timeline.activitySchedule')}
      </Button>
      <Button type="button" variant="secondary" disabled={disabled} onClick={onSeedbed}>
        {t('timeline.seedbedPlanning')}
      </Button>
      <Button type="button" variant="danger" disabled={actions.pending} onClick={cancel}>
        {t('timeline.cancel')}
      </Button>
    </div>
  );
}
