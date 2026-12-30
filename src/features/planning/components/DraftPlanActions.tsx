import type { PlanActionsPart } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { CloseDraft } from './CloseDraft';

/** The buttons under a plan draft, of which a phone keeps Schedule activities in view. While activities are chosen, what records them takes its place, in view on every screen. Its background also covers the page's bottom margin, where the list would show through. `onSeedbed` opens the seedbed planning. */
export function DraftPlanActions({ actions, onSeedbed }: { actions: PlanActionsPart; onSeedbed: () => void }) {
  const { t } = useI18n();
  const { disabled, hasRemovals, needsDraftSave, together } = actions;
  const chosen = [...together.chosen];
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" disabled={disabled} onClick={actions.addActivity}>
          {t('planning.addActivity')}
        </Button>
        {(actions.edited || actions.seedbedEdited) && !hasRemovals && (
          <Button type="button" variant="secondary" disabled={disabled} onClick={() => void actions.savePlan()}>
            {t('planning.saveDraftChanges')}
          </Button>
        )}
        <Button type="button" variant="secondary" disabled={disabled} onClick={onSeedbed}>
          {t('planning.seedbed')}
        </Button>
      </div>
      <CloseDraft {...actions.closing} />
      {chosen.length ? (
        <div
          data-phone-form-actions
          className="sticky bottom-0 z-1 flex flex-wrap items-center gap-2 border-t border-stone-200 bg-white py-2 after:absolute after:inset-x-0 after:top-full after:h-[max(1rem,env(safe-area-inset-bottom))] after:bg-inherit dark:border-stone-700 dark:bg-stone-900"
        >
          <p className="basis-full text-sm font-medium sm:flex-1 sm:basis-auto">
            {t('planning.chosenCount', { count: chosen.length })}
          </p>
          <Button type="button" width="auto" disabled={disabled || needsDraftSave} onClick={together.open}>
            {t('planning.recordChosen')}
          </Button>
          <Button
            type="button"
            width="auto"
            variant="secondary"
            onClick={() => together.choose(chosen, { chosen: false })}
          >
            {t('planning.chooseNone')}
          </Button>
        </div>
      ) : (
        <div data-phone-form-actions>
          <Button
            type="button"
            disabled={!actions.scheduleRows.length || disabled || needsDraftSave || actions.unsavedCalendarEdit}
            onClick={() => void actions.schedule(actions.scheduleRows, { close: true })}
          >
            {t('planning.scheduleActivities')}
          </Button>
        </div>
      )}
    </>
  );
}
