import { useRef } from 'react';
import type { ReactNode } from 'react';

import { useFocusReturn } from '@/shared/hooks/useFocusReturn';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useGuardedClose } from '@/shared/navigation/workspaceNavigationContext';

import { Button } from './Button';
import { useScopedId } from './FieldScope';
import { HeaderPlaceContext } from './headerPlace';

export type SidebarPanelProps = {
  id: string;
  title: string;
  children: ReactNode;
  onClose: () => void;
  /** The id of the control that gets the focus back when the panel closes. */
  focusTarget: string;
  closeDisabled?: boolean;
  /** One thing in the header: a `SidebarSubtitle` under the title, or controls before Close. */
  header?: ReactNode;
};

/**
 * A panel beside the screen, under it on a narrow window. A screen uses `EditorSidebar`, which
 * shows this on a wide window and a page on a phone; this alone is for the panel that must stay
 * a panel on a phone too. Close asks to save, discard or stay first when a form inside has changes,
 * as closing a Sheet does.
 */
export function SidebarPanel({ id, title, children, onClose, focusTarget, closeDisabled, header }: SidebarPanelProps) {
  const { t } = useI18n();
  const panelId = useScopedId(id);
  const returnFocusId = useScopedId(focusTarget);
  const panel = useRef<HTMLElement>(null);
  useFocusReturn(panel, returnFocusId);
  const { close } = useGuardedClose(panel, () => {
    onClose();
    // A panel that is hidden in place, not taken away, gives nothing back by itself.
    document.getElementById(returnFocusId)?.focus();
  });
  return (
    <aside
      ref={panel}
      id={panelId}
      data-editor-sidebar=""
      aria-label={title}
      className="flex max-h-[min(50%,max(6rem,calc(100%-13rem)))] min-h-0 min-w-0 shrink-0 flex-col border-t border-stone-200 bg-white lg:static lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-stone-800 dark:bg-stone-900"
    >
      <header className="flex min-h-12 shrink-0 items-center gap-1 border-b border-stone-200 px-3 dark:border-stone-800">
        {/* The title's row wraps, so that a subtitle takes the line under the title and controls stay beside it. */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1">
          <h2 className="min-w-0 flex-1 py-1 font-semibold">{title}</h2>
          <HeaderPlaceContext value="panel">{header}</HeaderPlaceContext>
        </div>
        <Button
          type="button"
          variant="quiet"
          width="auto"
          disabled={closeDisabled}
          aria-label={t('common.closeNamed', { name: title })}
          onClick={close}
        >
          {t('common.close')}
        </Button>
      </header>
      <div
        data-panel-scroll
        tabIndex={0}
        role="group"
        aria-label={title}
        className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3 break-words focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 xl:p-4"
      >
        {children}
      </div>
    </aside>
  );
}
