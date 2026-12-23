import type { ReactNode } from 'react';

import type { BedCatalogues, BedLeave, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedMessage } from '@/features/layout-editor/bed/hooks/useBedShortcuts';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  feedback: ReactNode;
  message: BedMessage;
  leave: BedLeave;
  catalogues: BedCatalogues;
  plan: BedPlanView;
};

/**
 * The messages over the bed editor's canvas: the garden's feedback, what a shortcut did, the
 * question before leaving an unsaved plan, and why the plan cannot be saved.
 */
export function BedPageNotices({ feedback, message, leave, catalogues, plan }: Props) {
  const { t } = useI18n();
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-30 max-h-[70%] space-y-2 overflow-y-auto [&>*]:pointer-events-auto [&>*]:rounded-lg [&>*]:shadow-lg">
      {feedback}
      {message.text && (
        <p role="status" className="bg-white px-3 py-2 text-sm dark:bg-stone-900">
          {message.text}
          <button type="button" className="ml-2 min-h-11 cursor-pointer px-2 underline" onClick={message.dismiss}>
            {t('editor.dismiss')}
          </button>
        </p>
      )}
      {leave.asking && (
        <section
          aria-label={t('editor.unappliedChanges')}
          className="shrink-0 space-y-2 border-b border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950"
        >
          <p>{t('editor.leaveHelp')}</p>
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
      {(catalogues.error || plan.error || plan.validationError) && (
        <div
          role="alert"
          className="shrink-0 space-y-1 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {/* One line each: a failed load, the last refused action, and why the plan is not saved. */}
          {catalogues.error && (
            <p>
              {catalogues.error}
              {!catalogues.loading && (
                <button
                  type="button"
                  className="ml-2 min-h-11 cursor-pointer px-2 underline"
                  onClick={catalogues.retry}
                >
                  {t('editor.retryReferences')}
                </button>
              )}
            </p>
          )}
          {plan.error && <p>{plan.error}</p>}
          {plan.validationError && plan.validationError !== plan.error && <p>{plan.validationError}</p>}
        </div>
      )}
    </div>
  );
}
