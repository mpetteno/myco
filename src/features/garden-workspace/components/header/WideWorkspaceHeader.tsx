import type { RefObject } from 'react';

import type { HeaderParts, WorkspaceHeaderView } from '@/features/garden-workspace/types/workspaceHeader';
import { HeaderMenu } from '@/shared/navigation/HeaderMenu';
import { WorkspaceMenu } from '@/shared/navigation/WorkspaceMenu';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { subduedText } from '@/shared/ui/classNames';
import { Logo } from '@/shared/ui/Logo';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

import { WorkspaceTitle } from './WorkspaceTitle';

type Props = {
  view: WorkspaceHeaderView;
  parts: HeaderParts;
  headingRef: RefObject<HTMLHeadingElement | null>;
};

/**
 * The workspace header on a wide screen. Over a bed it is a page header with the bed's way back;
 * over the garden, the garden's name, then the page and view selectors and the tools. Outside a
 * correction, on a narrow window the theme chip goes, as the menu has the themes; Undo and Redo stay.
 */
export function WideWorkspaceHeader({ view, parts, headingRef }: Props) {
  const { busy, isCorrection: correction, stateBesideTitle, controls } = view;
  const { stateSelector, viewSelector, planAction, draftButtons, notesAction, actions } = parts;
  const tools = (
    <>
      {!stateBesideTitle && stateSelector}
      {planAction}
      {draftButtons}
      {notesAction}
      {actions}
      <div className="hidden md:block">
        <ThemeToggle />
      </div>
      <WorkspaceMenu compact calendarDisabled={busy} />
    </>
  );

  // Between 640 and 1023 px the reason why Notes is off has no room beside the button.
  const notesReason = controls.notesReason && (
    <p
      className={`border-b border-stone-200 px-4 py-1 text-right text-xs lg:hidden dark:border-stone-800 ${subduedText}`}
    >
      {controls.notesReason}
    </p>
  );
  if (view.isBed)
    return (
      <>
        <PageHeader
          stackActions={controls.onChooseDraft ? 'xl' : 'sm'}
          tone={correction ? 'draft' : 'default'}
          back={<BackButton label={view.back.label} onClick={view.back.go} disabled={busy} />}
          actions={
            correction ? (
              <>
                {actions}
                <HeaderMenu calendarDisabled={busy} />
              </>
            ) : (
              tools
            )
          }
        >
          <PageTitle
            ref={headingRef}
            title={view.title}
            subtitle={view.subtitle}
            status={view.status}
            control={stateBesideTitle ? stateSelector : undefined}
          />
        </PageHeader>
        {notesReason}
      </>
    );

  return (
    <>
      <header
        data-editor-mode={correction ? 'correction' : undefined}
        data-page-header
        className="grid min-h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 border-b border-stone-200 bg-white px-2 py-1.5 max-[359px]:gap-0.5 max-[359px]:px-1 sm:gap-2 sm:px-4 dark:border-stone-800 dark:bg-stone-900"
      >
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2 lg:gap-4">
          <span className="hidden shrink-0 items-center gap-1.5 text-base font-semibold text-green-800 lg:flex dark:text-green-400">
            <Logo drawing="mark" size={24} />
            Myco
          </span>
          <h1 ref={headingRef} tabIndex={-1} className="min-w-0 text-left font-normal focus:outline-none">
            <WorkspaceTitle title={view.title} subtitle={view.subtitle} disabled={busy} onName={controls.onName} />
          </h1>
          {stateBesideTitle && stateSelector}
          {viewSelector}
        </div>
        <div className={`flex items-center gap-1 justify-self-end sm:gap-2 ${actionsClass(view)}`}>{tools}</div>
      </header>
      {notesReason}
    </>
  );
}

// How the action row sits: wrapped under the title with the list of drafts, beside it otherwise.
function actionsClass({ controls }: WorkspaceHeaderView): string {
  if (controls.onChooseDraft) return 'col-span-2 min-w-0 flex-wrap justify-end xl:col-span-1';
  if (controls.onPlan || controls.onNotes) return 'col-span-2 sm:col-span-1';
  return '';
}
