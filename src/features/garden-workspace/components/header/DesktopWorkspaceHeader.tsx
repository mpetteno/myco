import type { ReactNode, RefObject } from 'react';

import type { HeaderParts } from '@/features/garden-workspace/types/workspaceHeader';

import { WorkspaceTitle } from './WorkspaceTitle';

type Props = {
  title: string;
  subtitle?: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onName?: () => void;
  busy: boolean;
  parts: HeaderParts;
  /** The actions shown beside the menu on a wide screen and inside it on a narrow one. */
  compactActions: ReactNode;
  placement: { readonly correction: boolean; readonly stateBesideTitle: boolean; readonly actionsClass: string };
};

export function DesktopWorkspaceHeader({
  title,
  subtitle,
  headingRef,
  onName,
  busy,
  parts,
  compactActions,
  placement,
}: Props) {
  const { stateSelector, viewSelector, planAction, draftButtons, notesAction } = parts;
  return (
    <header
      data-editor-mode={placement.correction ? 'correction' : undefined}
      data-page-header
      className="grid min-h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 border-b border-stone-200 bg-white px-2 py-1.5 max-[359px]:gap-0.5 max-[359px]:px-1 sm:gap-2 sm:px-4 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2 lg:gap-4">
        <span className="hidden shrink-0 text-base font-semibold text-green-800 lg:block dark:text-green-400">
          Myco
        </span>
        <h1 ref={headingRef} tabIndex={-1} className="min-w-0 text-left font-normal focus:outline-none">
          <WorkspaceTitle title={title} subtitle={subtitle} disabled={busy} onName={onName} />
        </h1>
        {placement.stateBesideTitle && stateSelector}
        {viewSelector}
      </div>
      <div className={`flex items-center gap-1 justify-self-end sm:gap-2 ${placement.actionsClass}`}>
        {!placement.stateBesideTitle && stateSelector}
        {planAction}
        {draftButtons}
        {notesAction}
        {compactActions}
      </div>
    </header>
  );
}
