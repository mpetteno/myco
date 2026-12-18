import type { ReactNode } from 'react';

import { useWorkspacePage } from '@/features/garden-workspace/hooks/workspacePageContext';
import {
  headerBack,
  headerNoteScope,
  headerSubtitle,
  phoneBackLabel,
} from '@/features/garden-workspace/utils/workspaceHeaderText';
import type { EditorHeaderContext } from '@/features/layout-editor/garden/types/editorHeader';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

import { WorkspaceHeader } from './WorkspaceHeader';

type Props = {
  /** What the screen under the header adds: its title, its way back, its own actions. */
  context?: EditorHeaderContext;
  /** The header stands above the list of drafts, where a draft's own controls have no place. */
  draftPicker?: boolean;
};

/** The header of the garden workspace for whichever screen is open, with the workspace's error under it on a phone. */
export function WorkspacePageHeader({ context = {}, draftPicker = false }: Props) {
  const { t, locale } = useI18n();
  const workspace = useWorkspacePage();
  const {
    phone,
    page,
    gardenView,
    metadata,
    phoneInspection,
    draft,
    correction,
    acting,
    chooserOpen,
    busy,
    reading,
    workLoaded,
    workError,
    feedback,
    planPrompt,
    chooseGardens,
    openCalendarFromMenu,
    changePage,
    changeGardenView,
    beginPlan,
    openDraftPicker,
    openDraftActions,
    closePhoneInspection,
    openNotes,
  } = workspace;
  if (phone && phoneInspection && page === 'inspect') {
    const returnToRecap = !context.back || context.bedId === phoneInspection.bedId;
    return (
      <>
        <PageHeader
          back={
            <BackButton
              label={t(returnToRecap ? 'phone.backToRecap' : 'editor.backGarden')}
              disabled={busy || context.disabled}
              onClick={returnToRecap ? closePhoneInspection : context.back!}
            />
          }
          actions={
            <>
              <ThemeToggle />
              <WorkspaceNav phoneMenu onChooseGardens={chooseGardens} onOpenCalendar={openCalendarFromMenu} />
            </>
          }
        >
          <PageTitle
            title={context.title ?? (gardenView === 'seedbed' ? t('seedbed.title') : metadata.name)}
            subtitle={context.title ? metadata.name : undefined}
          />
        </PageHeader>
        {feedback}
      </>
    );
  }
  const choosingDraft = page === 'drafts' && !correction && (chooserOpen || !draft);
  const showDraftControls = page === 'drafts' && !correction && !!draft && !draftPicker;
  const subtitle = headerSubtitle(workspace, context, { choosingDraft }, { t, locale });
  const title =
    context.title ??
    correction?.event.title ??
    (page === 'drafts' && !choosingDraft ? draft?.title : undefined) ??
    metadata.name;
  const subtitleParts = correction ? [subtitle, context.subtitle] : [context.subtitle, subtitle];
  const noteScope = headerNoteScope(workspace, context);
  const noteTarget = context.noteTarget ?? noteScope;
  return (
    <>
      <WorkspaceHeader
        heading={{
          title,
          subtitle: subtitleParts.filter(Boolean).join(' · ') || undefined,
          status: context.status,
          focusKey: context.focusKey,
          backLabel: context.backLabel ?? phoneBackLabel(workspace, t),
        }}
        mode={{ phone, draftPicker, correction: !!correction, bed: !!context.back }}
        navigation={{
          page,
          onPage: (next) => {
            if (next !== page)
              changePage(next, context.bedId && context.title ? { id: context.bedId, name: context.title } : undefined);
          },
          view: gardenView,
          onView: changeGardenView,
          viewBusy: page === 'inspect' && reading,
          onName: page === 'inspect' ? chooseGardens : undefined,
          onBack: headerBack(workspace, context.back),
        }}
        tools={{
          onPlan: page === 'drafts' && !correction ? () => beginPlan(context.bedId) : undefined,
          planDisabled: !draft || !!chooserOpen || acting,
          onDraftActions: showDraftControls ? openDraftActions : undefined,
          onChooseDraft: showDraftControls ? () => openDraftPicker(context.bedId) : undefined,
          onNotes: correction ? undefined : () => openNotes({ target: noteScope, defaultTarget: noteTarget }),
          notesDisabled: !workLoaded || workError || reading || acting,
          actions: context.actions,
        }}
        menu={{ onChooseGardens: chooseGardens, onOpenCalendar: openCalendarFromMenu }}
        busy={busy || context.disabled}
      />
      {phone && feedback}
      {phone && page === 'drafts' && planPrompt}
    </>
  );
}

/** The header of each screen of the workspace. It reads the page through its context, so one function serves every screen and every render. */
export function renderWorkspaceHeader(context?: EditorHeaderContext): ReactNode {
  return <WorkspacePageHeader context={context} />;
}
