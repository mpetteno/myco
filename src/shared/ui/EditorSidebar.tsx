import type { ReactNode, Ref } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { subduedText } from './classNames';
import { useScopedId } from './FieldScope';
import { Sheet } from './Sheet';

/** Text and controls in the header of the panel. */
export type SidebarHeader = {
  subtitle?: string;
  /** Controls in the header of the panel, before the one that hides it. */
  actions?: ReactNode;
};

/** How the panel is hidden. */
export type SidebarClose = {
  onClose: () => void;
  /** The id of the control that gets the focus back when the panel is closed. */
  focusTarget: string;
  disabled?: boolean;
};

/** How the panel shows on a wide screen and on a phone. */
export type SidebarDisplay = {
  /** Shows the panel on a wide screen while `open` is not given. */
  desktopDefault?: boolean;
  /** On a phone the panel opens as a sheet that fills the screen. */
  phoneFull?: boolean;
  /** The label of the back arrow of that sheet. The label that hides the panel unless given. */
  phoneBackLabel?: string;
};

type Props = {
  id: string;
  title: string;
  /** Not given, the panel is hidden unless `display.desktopDefault` shows it. */
  open?: boolean;
  header?: SidebarHeader;
  close: SidebarClose;
  display?: SidebarDisplay;
  /** The part of the panel that scrolls. */
  bodyRef?: Ref<HTMLDivElement>;
  children: ReactNode;
};

export function EditorSidebar({
  id,
  title,
  open,
  header: { subtitle, actions } = {},
  close: { onClose, focusTarget, disabled: closeDisabled },
  display: { desktopDefault, phoneFull, phoneBackLabel } = {},
  bodyRef,
  children,
}: Props) {
  const { t } = useI18n();
  const panelId = useScopedId(id);
  const returnFocusId = useScopedId(focusTarget);
  const phone = usePhoneLayout();
  const navigation = useWorkspaceNavigation();
  function closePanel() {
    onClose();
    document.getElementById(returnFocusId)?.focus();
  }
  if (phone && phoneFull)
    return open ? (
      <Sheet
        title={title}
        bodyRef={bodyRef}
        tools={actions}
        dismissible={!closeDisabled}
        onClose={() => (navigation ? navigation.request(onClose) : onClose())}
        phone={{ full: true, backLabel: phoneBackLabel ?? t('editor.hideControls') }}
        focus={{ returnId: returnFocusId }}
      >
        <aside id={panelId} aria-label={title} className="space-y-4 break-words">
          {subtitle && <p className={`text-sm ${subduedText}`}>{subtitle}</p>}
          {children}
        </aside>
      </Sheet>
    ) : null;

  return (
    <aside
      id={panelId}
      aria-label={title}
      hidden={open === false}
      className={`${open ? 'flex' : 'hidden'} editor-calendar-panel max-h-[min(50%,max(6rem,calc(100%-13rem)))] min-h-0 min-w-0 shrink-0 flex-col border-t border-stone-200 bg-white lg:static ${desktopDefault ? 'lg:flex' : ''} lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-stone-800 dark:bg-stone-900`}
    >
      <header className="flex min-h-12 shrink-0 items-center gap-1 border-b border-stone-200 px-3 dark:border-stone-800">
        <div className="min-w-0 flex-1 py-1">
          <h2 className="font-semibold">{title}</h2>
          {subtitle && <p className="text-sm break-words">{subtitle}</p>}
        </div>
        {actions}
        <button
          type="button"
          disabled={closeDisabled}
          onClick={closePanel}
          className="min-h-11 shrink-0 cursor-pointer rounded-lg px-2 text-sm focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50"
        >
          {t('editor.hideControls')}
        </button>
      </header>
      <div
        ref={bodyRef}
        tabIndex={0}
        role="region"
        aria-label={title}
        className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-3 break-words focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 xl:p-4"
      >
        {children}
      </div>
    </aside>
  );
}
