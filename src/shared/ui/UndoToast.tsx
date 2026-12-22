import { useContext, useId, useLayoutEffect, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { Button } from './Button';
import { pagePlace, UndoMessagesContext } from './undoMessages';

/**
 * A place where the app's Undo message can show: at the bottom, above a toolbar. The host has
 * one for the page (`page`) and every Sheet has its own, and the one opened last draws the
 * message. Its line stays in the page while empty, so the message is announced when it
 * arrives: a live region without the status role, so a page's status lines stay the only
 * statuses in it.
 */
export function UndoToast({ page = false }: { page?: boolean }) {
  const { t } = useI18n();
  const messages = useContext(UndoMessagesContext);
  const own = useId();
  const place = page ? pagePlace : own;
  const state = useSyncExternalStore(messages?.subscribe ?? unheard, () => messages?.state());
  // The page is a place from the start; a sheet's place opens and closes with it.
  useLayoutEffect(() => (page ? undefined : messages?.opened(place)), [messages, page, place]);
  if (!messages || !state) return null;
  const shown = state.places.at(-1) === place ? state.shown : undefined;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-3 flex justify-center px-4">
      <div
        data-undo-toast={shown ? '' : undefined}
        className={
          shown
            ? 'pointer-events-auto flex max-w-full items-center gap-2 rounded-lg border border-stone-300 bg-white py-1 pr-1 pl-4 text-stone-900 shadow-lg dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100'
            : 'sr-only'
        }
        onPointerEnter={() => messages.hold('pointer')}
        onPointerLeave={() => messages.release('pointer')}
        onFocus={() => messages.hold('focus')}
        onBlur={() => messages.release('focus')}
      >
        <p aria-live="polite" className="min-w-0 text-sm font-medium">
          {shown && messageText(t, shown.message)}
        </p>
        {shown && (
          <>
            <span aria-hidden="true">·</span>
            <Button
              type="button"
              variant="quiet"
              width="auto"
              onClick={() => {
                // Drawn at once, so what was restored is in the page when the focus moves to it.
                flushSync(() => {
                  messages.dismiss(shown.id);
                  shown.onUndo();
                });
                shown.focus()?.focus();
              }}
            >
              {t('editor.undo')}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

// The subscription of a place with no store over it: nothing to hear.
function unheard(): () => void {
  return () => {};
}
