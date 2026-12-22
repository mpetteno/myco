import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useScopedId } from './FieldScope';
import { Sheet } from './Sheet';
import { SheetTools } from './SheetTools';
import { SidebarPanel } from './SidebarPanel';
import type { SidebarPanelProps } from './SidebarPanel';

type Props = SidebarPanelProps & {
  /** The label of the back arrow of the page a phone shows. The label that hides the panel unless given. */
  phoneBackLabel?: string;
};

/**
 * A screen's side panel: a panel beside the screen on a wide window, a page over it on a phone.
 * It is there while it is drawn: a screen that closes it stops drawing it.
 */
export function EditorSidebar({
  id,
  title,
  children,
  onClose,
  focusTarget,
  closeDisabled,
  header,
  phoneBackLabel,
}: Props) {
  const { t } = useI18n();
  const panelId = useScopedId(id);
  const returnFocusId = useScopedId(focusTarget);
  const phoneLayout = usePhoneLayout();
  if (!phoneLayout)
    return (
      <SidebarPanel
        id={id}
        title={title}
        onClose={onClose}
        focusTarget={focusTarget}
        closeDisabled={closeDisabled}
        header={header}
      >
        {children}
      </SidebarPanel>
    );
  return (
    <Sheet
      full
      title={title}
      dismissible={!closeDisabled}
      onClose={onClose}
      backLabel={phoneBackLabel ?? t('editor.hideControls')}
      returnFocusId={returnFocusId}
    >
      {header && <SheetTools>{header}</SheetTools>}
      <aside id={panelId} aria-label={title} className="space-y-4 break-words">
        {children}
      </aside>
    </Sheet>
  );
}
