import { useEffect, useRef, useState } from 'react';

import { ChooseDraftPrompt } from '@/features/garden-workspace/components/ChooseDraftPrompt';
import { WorkspaceError } from '@/features/garden-workspace/components/WorkspaceError';
import { useWorkspaceHeader } from '@/features/garden-workspace/hooks/useWorkspaceHeader';
import type { HeaderPage, HeaderParts } from '@/features/garden-workspace/types/workspaceHeader';
import type { EditorHeaderContext } from '@/features/layout-editor/garden/types/editorHeader';
import { focusIfShown } from '@/shared/ui/focusIfShown';

import { PhoneWorkspaceHeader } from './PhoneWorkspaceHeader';
import { WideWorkspaceHeader } from './WideWorkspaceHeader';
import { WorkspaceDraftButtons } from './WorkspaceDraftButtons';
import { WorkspaceNotesButton } from './WorkspaceNotesButton';
import { WorkspacePlanButton } from './WorkspacePlanButton';
import { WorkspaceStateSelect } from './WorkspaceStateSelect';
import { WorkspaceViewToggle } from './WorkspaceViewToggle';

type Props = {
  /** The workspace page the header belongs to. */
  page: HeaderPage;
  /** What the screen under the header adds: its title, its way back, its own actions. */
  context?: EditorHeaderContext;
  /** The header stands above the list of drafts, where a draft's own controls have no place. */
  showsDraftList?: boolean;
};

/** The header of the garden workspace for whichever screen is open, with the workspace's notices under it on a phone. */
export function WorkspacePageHeader({ page, context = {}, showsDraftList = false }: Props) {
  const view = useWorkspaceHeader(page, context, showsDraftList);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const { controls, busy } = view;
  useEffect(() => {
    if (view.focusKey) focusIfShown(headingRef.current);
  }, [view.focusKey]);

  // The page and view selectors and Notes close the phone's Tools sheet when used from it; the
  // screen's own actions leave it open.
  const parts: HeaderParts = {
    stateSelector: (
      <WorkspaceStateSelect
        page={controls.page}
        disabled={busy}
        onChange={(next) => {
          setToolsOpen(false);
          controls.onPage(next);
        }}
      />
    ),
    viewSelector: controls.onView && (
      <WorkspaceViewToggle
        view={controls.view}
        disabled={busy || controls.viewBusy}
        onView={(next) => {
          setToolsOpen(false);
          controls.onView?.(next);
        }}
      />
    ),
    planAction: controls.onPlan && (
      <WorkspacePlanButton disabled={busy || controls.planDisabled} onPlan={controls.onPlan} />
    ),
    draftButtons: (
      <WorkspaceDraftButtons
        disabled={busy || controls.planDisabled}
        onDraftActions={controls.onDraftActions}
        onChooseDraft={controls.onChooseDraft}
      />
    ),
    notesAction: controls.onNotes && (
      <WorkspaceNotesButton
        disabled={busy || controls.notesDisabled}
        reason={controls.notesReason}
        reasonInLine={!view.isPhone}
        onNotes={() => {
          setToolsOpen(false);
          controls.onNotes?.();
        }}
      />
    ),
    actions: controls.actions,
  };

  if (!view.isPhone) return <WideWorkspaceHeader view={view} parts={parts} headingRef={headingRef} />;
  return (
    <>
      <PhoneWorkspaceHeader
        view={view}
        parts={parts}
        headingRef={headingRef}
        toolsOpen={toolsOpen}
        onToolsOpen={setToolsOpen}
      />
      <WorkspaceError notices={page.notices} />
      {page.data.page === 'drafts' && <ChooseDraftPrompt notices={page.notices} />}
    </>
  );
}
