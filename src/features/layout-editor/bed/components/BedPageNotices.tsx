import type { ReactNode } from 'react';

import type { BedCatalogues, BedLeave, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedMessage } from '@/features/layout-editor/bed/hooks/useBedShortcuts';
import { fieldProblemName } from '@/features/layout-editor/bed/utils/fieldProblemNames';
import { messageText } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  feedback: ReactNode;
  message: BedMessage;
  leave: BedLeave;
  catalogues: BedCatalogues;
  plan: BedPlanView;
  /** Why the plan is not saved, as far as no field on the screen says it. */
  reasons: readonly string[];
};

/**
 * The messages over the bed editor's canvas: the garden's feedback, what a shortcut did, the
 * question before leaving an unsaved plan, and why the plan cannot be saved.
 */
export function BedPageNotices({ feedback, message, leave, catalogues, plan, reasons }: Props) {
  const { t } = useI18n();
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-30 max-h-[70%] space-y-2 overflow-y-auto [&>*]:pointer-events-auto [&>*]:rounded-lg [&>*]:shadow-lg">
      {feedback}
      <div className={message.text ? 'bg-white px-3 py-2 text-sm dark:bg-stone-900' : 'sr-only'}>
        <span role="status">{message.text}</span>
        {message.text && (
          <button type="button" className="ml-2 min-h-11 cursor-pointer px-2 underline" onClick={message.dismiss}>
            {t('editor.dismiss')}
          </button>
        )}
      </div>
      {leave.asking && (
        <section
          aria-label={t('editor.unappliedChanges')}
          className="shrink-0 space-y-2 border-b border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950"
        >
          <p>{leaveHelp(plan, reasons, t)}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={leave.discard}>
              {t('editor.discardReturn')}
            </Button>
            <Button variant="secondary" onClick={leave.keepEditing}>
              {t('editor.keepEditing')}
            </Button>
          </div>
        </section>
      )}
      {/*
       * One line each: a failed load, the last refused action, and why the plan is not saved. It
       * stays in the page while empty and is read when the screen reader is idle, as a value being
       * typed can be wrong for a moment.
       */}
      <div
        role="status"
        data-testid="bed-notice"
        className="shrink-0 space-y-1 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 empty:sr-only dark:border-red-900 dark:bg-red-950 dark:text-red-200"
      >
        {catalogues.error && (
          <p>
            {catalogues.error}
            {!catalogues.loading && (
              <button type="button" className="ml-2 min-h-11 cursor-pointer px-2 underline" onClick={catalogues.retry}>
                {t('editor.retryReferences')}
              </button>
            )}
          </p>
        )}
        {reasons.map((reason) => (
          <p key={reason}>{reason}</p>
        ))}
      </div>
    </div>
  );
}

// What to correct before going back: the field that is wrong, or why the plan is not saved.
function leaveHelp(plan: BedPlanView, reasons: readonly string[], t: Translator): string {
  const { fieldProblem: problem, areaPlan } = plan;
  if (!problem) return t('editor.leaveHelp', { reason: reasons.join(' ') });
  return t('editor.leaveFieldHelp', {
    area: areaPlan.areas.indexOf(problem.area) + 1,
    field: messageText(t, fieldProblemName(problem)),
  });
}
