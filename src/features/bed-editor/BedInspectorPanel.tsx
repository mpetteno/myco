import type { ReactNode } from 'react';
import { EditorSidebar } from '../../shared/ui/EditorSidebar';

type Props = {
  title: string;
  open?: boolean;
  focusTarget: string;
  onClose: () => void;
  children: ReactNode;
};

export function BedInspectorPanel({ title, open, focusTarget, onClose, children }: Props) {
  return <EditorSidebar id="bed-inspector" title={title} open={open} desktopDefault={open === undefined}
    focusTarget={focusTarget} onClose={onClose}>{children}</EditorSidebar>;
}
