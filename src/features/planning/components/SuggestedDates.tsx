import { useLayoutEffect, useRef } from 'react';

import type { PlanDatesPart } from '@/features/planning/types/draftPlanScreen';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { nothingFocused } from '@/shared/ui/focusIfShown';
import { StatusText } from '@/shared/ui/StatusText';

/** Gives every activity without a date the one suggested for it, in one press that can be undone. */
export function SuggestedDates({ dates }: { dates: PlanDatesPart }) {
  const { t } = useI18n();
  const { suggestedDatesOffered: offered, suggestedDatesKept: kept, disabled } = dates;
  const offerButton = useRef<HTMLButtonElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const pressed = useRef(false);
  // The button pressed goes when it has nothing left to do: the other one takes the focus.
  useLayoutEffect(() => {
    if (!pressed.current) return;
    pressed.current = false;
    if (nothingFocused()) (undoButton.current ?? offerButton.current)?.focus();
  }, [offered, kept]);
  const press = (action: () => void) => () => {
    pressed.current = true;
    action();
  };
  if (!offered && !kept) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {offered && (
        <Button
          ref={offerButton}
          type="button"
          width="auto"
          variant="secondary"
          disabled={disabled}
          onClick={press(dates.takeSuggestedDates)}
        >
          {t('planning.useSuggestedDates')}
        </Button>
      )}
      <StatusText>{kept > 0 && t('planning.suggestedDatesAdded', { count: kept })}</StatusText>
      {kept > 0 && (
        <Button
          ref={undoButton}
          type="button"
          width="auto"
          variant="secondary"
          disabled={disabled}
          onClick={press(dates.undo)}
        >
          {t('editor.undo')}
        </Button>
      )}
    </div>
  );
}
