import type { PlanDraftScreen } from '@/features/planning/hooks/usePlanDraftController';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';

/** The buttons under a plan draft. `onSeedbed` opens the seedbed planning. */
export function PlanDraftActions({ screen, onSeedbed }: { screen: PlanDraftScreen; onSeedbed: () => void }) {
  const { t } = useI18n();
  const { disabled, hasRemovals, needsDraftSave } = screen;
  // Cancel leaves like Back to draft: with unsaved changes it asks first.
  const cancel = useGuardedBack(screen.onClose);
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
        type="button"
        disabled={!screen.scheduleRows.length || disabled || needsDraftSave || screen.unsavedCalendarEdit}
        onClick={() => void screen.schedule(screen.scheduleRows, { close: true })}
      >
        {t('timeline.activitySchedule')}
      </Button>
      <Button type="button" variant="secondary" disabled={disabled} onClick={onSeedbed}>
        {t('timeline.seedbedPlanning')}
      </Button>
      <Button type="button" variant="danger" disabled={screen.pending} onClick={cancel}>
        {t('timeline.cancel')}
      </Button>
    </div>
  );
}
