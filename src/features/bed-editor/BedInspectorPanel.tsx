import type { ReactNode } from 'react';

import { EditorSidebar } from '../../shared/ui/EditorSidebar';

type Props = {
  title: string;
  subtitle?: string;
  open?: boolean;
  focusTarget: string;
  onClose: () => void;
  children: ReactNode;
  phoneFull?: boolean;
  phoneBackLabel?: string;
};

export function BedInspectorPanel({
  title,
  subtitle,
  open,
  focusTarget,
  onClose,
  children,
  phoneFull,
  phoneBackLabel,
}: Props) {
  return (
    <EditorSidebar
      id="bed-inspector"
      title={title}
      subtitle={subtitle}
      open={open}
      desktopDefault={open === undefined}
      focusTarget={focusTarget}
      onClose={onClose}
      phoneFull={phoneFull}
      phoneBackLabel={phoneBackLabel}
    >
      {children}
    </EditorSidebar>
  );
}
