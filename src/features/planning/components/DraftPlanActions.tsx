import type { PlanActionsPart } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

/** The buttons under a plan draft, of which a phone keeps Schedule activities in view. `onSeedbed` opens the seedbed planning. */
export function DraftPlanActions({ actions, onSeedbed }: { actions: PlanActionsPart; onSeedbed: () => void }) {
  const { t } = useI18n();
  const { disabled, hasRemovals, needsDraftSave } = actions;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {!actions.activityFocus && (
          <Button type="button" variant="secondary" disabled={disabled} onClick={actions.addActivity}>
            {t('planning.addActivity')}
          </Button>
        )}
        {(actions.edited || actions.seedbedEdited) && !hasRemovals && (
          <Button type="button" variant="secondary" disabled={disabled} onClick={() => void actions.savePlan()}>
            {t('planning.saveDraftChanges')}
          </Button>
        )}
        <Button type="button" variant="secondary" disabled={disabled} onClick={onSeedbed}>
          {t('planning.seedbed')}
        </Button>
      </div>
      <div data-phone-form-actions>
        <Button
          type="button"
          disabled={!actions.scheduleRows.length || disabled || needsDraftSave || actions.unsavedCalendarEdit}
          onClick={() => void actions.schedule(actions.scheduleRows, { close: true })}
        >
          {t('planning.scheduleActivities')}
        </Button>
      </div>
    </>
  );
}
