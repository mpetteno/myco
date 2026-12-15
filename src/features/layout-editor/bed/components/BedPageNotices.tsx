import type { ReactNode } from 'react';

import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { BedLeavePrompt } from './BedLeavePrompt';

type Props = {
  editor: BedEditor;
  feedback: ReactNode;
  shortcuts: { message: string; dismiss: () => void };
};

/**
 * The messages over the bed editor's canvas: the garden's feedback, what a shortcut did, the
 * prompt before leaving an unsaved plan, and why the plan cannot be saved.
 */
export function BedPageNotices({ editor, feedback, shortcuts }: Props) {
  const { t } = useI18n();
  const { draft } = editor;
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-30 max-h-[70%] space-y-2 overflow-y-auto [&>*]:pointer-events-auto [&>*]:rounded-lg [&>*]:shadow-lg">
      {feedback}
      {shortcuts.message && (
        <p role="status" className="bg-white px-3 py-2 text-sm dark:bg-stone-900">
          {shortcuts.message}
          <button type="button" className="ml-2 min-h-11 cursor-pointer px-2 underline" onClick={shortcuts.dismiss}>
            {t('editor.dismiss')}
          </button>
        </p>
      )}
      {editor.confirmLeave && (
        <BedLeavePrompt onDiscard={editor.discardAndBack} onCancel={() => editor.setConfirmLeave(false)} />
      )}
      {(draft.referenceError || draft.error || editor.validation) && (
        <div
          role="alert"
          className="shrink-0 space-y-1 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {/* One line each: a failed load, the last refused action, and why the plan is not saved. */}
          {draft.referenceError && (
            <p>
              {draft.referenceError}
              {!draft.loading && (
                <button type="button" className="ml-2 min-h-11 cursor-pointer px-2 underline" onClick={draft.retry}>
                  {t('editor.retryReferences')}
                </button>
              )}
            </p>
          )}
          {draft.error && <p>{draft.error}</p>}
          {editor.validation && editor.validation !== draft.error && <p>{editor.validation}</p>}
        </div>
      )}
    </div>
  );
}
