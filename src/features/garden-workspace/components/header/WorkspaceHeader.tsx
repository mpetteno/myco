import { useEffect, useRef, useState } from 'react';

import type {
  HeaderHeading,
  HeaderMenu,
  HeaderMode,
  HeaderNavigation,
  HeaderParts,
  HeaderTools,
} from '@/features/garden-workspace/types/workspaceHeader';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

import { DesktopWorkspaceHeader } from './DesktopWorkspaceHeader';
import { PhoneWorkspaceHeader } from './PhoneWorkspaceHeader';
import { WorkspaceDraftButtons } from './WorkspaceDraftButtons';
import { WorkspaceNotesButton } from './WorkspaceNotesButton';
import { WorkspacePlanButton } from './WorkspacePlanButton';
import { WorkspaceStateSelect } from './WorkspaceStateSelect';
import { WorkspaceViewToggle } from './WorkspaceViewToggle';

type Props = {
  heading: HeaderHeading;
  mode: HeaderMode;
  navigation: HeaderNavigation;
  tools: HeaderTools;
  menu: HeaderMenu;
  busy?: boolean;
};

export function WorkspaceHeader({ heading, mode, navigation, tools, menu, busy = false }: Props) {
  const { t } = useI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const { draftPicker = false, correction = false, bed = false } = mode;
  const { page, view, viewBusy = false } = navigation;
  const { onPlan, onNotes, onChooseDraft, actions } = tools;
  const showTools = !draftPicker && (!correction || !!actions);
  const stateBesideTitle = page === 'drafts' && !correction;
  useEffect(() => {
    if (heading.focusKey && !headingRef.current?.closest('[hidden], [inert]'))
      headingRef.current?.focus({ preventScroll: true });
  }, [heading.focusKey]);

  const parts: HeaderParts = {
    stateSelector: (
      <WorkspaceStateSelect
        page={page}
        disabled={busy}
        onChange={(next) => {
          setToolsOpen(false);
          navigation.onPage(next);
        }}
      />
    ),
    viewSelector: !correction && page === 'inspect' && (
      <WorkspaceViewToggle
        view={view}
        disabled={busy || viewBusy}
        onView={(next) => {
          setToolsOpen(false);
          navigation.onView(next);
        }}
      />
    ),
    planAction: onPlan && <WorkspacePlanButton disabled={busy || !!tools.planDisabled} onPlan={onPlan} />,
    draftButtons: (
      <WorkspaceDraftButtons
        disabled={busy || !!tools.planDisabled}
        onDraftActions={tools.onDraftActions}
        onChooseDraft={onChooseDraft}
      />
    ),
    notesAction: onNotes && (
      <WorkspaceNotesButton
        disabled={busy || !!tools.notesDisabled}
        onNotes={() => {
          setToolsOpen(false);
          onNotes();
        }}
      />
    ),
    actions,
  };

  if (mode.phone)
    return (
      <PhoneWorkspaceHeader
        heading={heading}
        headingRef={headingRef}
        mode={{ correction, bed, stateBesideTitle }}
        navigation={navigation}
        menu={menu}
        busy={busy}
        parts={parts}
        tools={{ shown: showTools, open: toolsOpen, setOpen: setToolsOpen }}
      />
    );

  const headerActions = (
    <>
      {actions}
      <ThemeToggle />
    </>
  );
  const compactActions = (
    <>
      <div className="hidden items-center gap-2 md:flex">{headerActions}</div>
      <WorkspaceNav compactActions={headerActions} onOpenCalendar={menu.onOpenCalendar} calendarDisabled={busy} />
    </>
  );

  if (bed)
    return (
      <PageHeader
        stackActions={onChooseDraft ? 'xl' : 'sm'}
        tone={correction ? 'draft' : 'default'}
        back={
          <BackButton label={heading.backLabel ?? t('editor.backGarden')} onClick={navigation.onBack} disabled={busy} />
        }
        actions={
          correction ? (
            <>
              {headerActions}
              <WorkspaceNav onOpenCalendar={menu.onOpenCalendar} calendarDisabled={busy} />
            </>
          ) : (
            <>
              {!stateBesideTitle && parts.stateSelector}
              {parts.planAction}
              {parts.draftButtons}
              {parts.notesAction}
              {compactActions}
            </>
          )
        }
      >
        <PageTitle
          ref={headingRef}
          title={heading.title}
          subtitle={heading.subtitle}
          status={heading.status}
          control={stateBesideTitle ? parts.stateSelector : undefined}
        />
      </PageHeader>
    );

  return (
    <DesktopWorkspaceHeader
      title={heading.title}
      subtitle={heading.subtitle}
      headingRef={headingRef}
      onName={navigation.onName}
      busy={busy}
      parts={parts}
      compactActions={compactActions}
      placement={{ correction, stateBesideTitle, actionsClass: actionsClass(tools) }}
    />
  );
}

// How the action row sits: wrapped under the title with the draft picker, beside it otherwise.
function actionsClass({ onChooseDraft, onPlan, onNotes }: HeaderTools): string {
  if (onChooseDraft) return 'col-span-2 min-w-0 flex-wrap justify-end xl:col-span-1';
  if (onPlan || onNotes) return 'col-span-2 sm:col-span-1';
  return '';
}
