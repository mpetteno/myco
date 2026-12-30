import { useId } from 'react';

import type { CloseDraftPart } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

/** Closes the draft from its plan. Until all its work is done, it says what the button waits for. */
export function CloseDraft({ ready, disabled = false, onClose }: CloseDraftPart) {
  const { t } = useI18n();
  const helpId = useId();
  return (
    <div className="space-y-1">
      <Button
        type="button"
        variant="danger"
        disabled={!ready || disabled}
        aria-describedby={ready ? undefined : helpId}
        onClick={onClose}
      >
        {t('draft.close')}
      </Button>
      {!ready && (
        <p id={helpId} className="text-sm text-stone-600 dark:text-stone-300">
          {t('planning.closeDraftHelp')}
        </p>
      )}
    </div>
  );
}
