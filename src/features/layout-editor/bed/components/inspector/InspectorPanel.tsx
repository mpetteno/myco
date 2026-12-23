import type { ReactNode } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { SidebarSubtitle } from '@/shared/ui/SidebarSubtitle';

type Props = {
  title: string;
  subtitle?: string;
  /** Not given, the panel shows from a large screen up and a phone does not show it. */
  open?: boolean;
  focusTarget: string;
  onClose: () => void;
  children: ReactNode;
  phoneBackLabel?: string;
};

/** The side panel of a bed's tools or summary, or of the garden's summary. Closed on a wide screen it stays in place, hidden, and keeps what was typed in it. */
export function InspectorPanel({ title, subtitle, open, focusTarget, onClose, children, phoneBackLabel }: Props) {
  const phoneLayout = usePhoneLayout();
  const panel = (
    <EditorSidebar
      id="bed-inspector"
      title={title}
      focusTarget={focusTarget}
      onClose={onClose}
      phoneBackLabel={phoneBackLabel}
      header={subtitle && <SidebarSubtitle>{subtitle}</SidebarSubtitle>}
    >
      {children}
    </EditorSidebar>
  );
  // A phone shows the panel as a page, so a closed one is not there.
  if (phoneLayout) return open ? panel : null;
  return (
    <div hidden={open === false} className={wideDisplay(open)}>
      {panel}
    </div>
  );
}

// The wrapper adds no box of its own: the panel inside lays out as if it stood in the wrapper's place.
function wideDisplay(open: boolean | undefined): string {
  if (open === undefined) return 'hidden lg:contents';
  return open ? 'contents' : 'hidden';
}
