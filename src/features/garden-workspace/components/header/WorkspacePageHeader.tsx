import type { ReactNode } from 'react';

import { formatDraftDate } from '@/domain/activities/gardenTimeline';
import type { NoteTarget } from '@/domain/notes/noteModel';
import { dayKey } from '@/domain/records/gardenHistory';
import { useWorkspacePage } from '@/features/garden-workspace/hooks/workspacePageContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { PageHeader } from '@/shared/ui/PageHeader';

import type { EditorHeaderContext } from './WorkspaceHeader';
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
  const {
    user,
    phone,
    page,
    gardenView,
    metadata,
    inspection,
    phoneInspection,
    phoneBedEdit,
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
    request,
    chooseGardens,
    openCalendarFromMenu,
    changePage,
    changeGardenView,
    backFromPhoneDraft,
    beginPlan,
    openDraftPicker,
    openDraftActions,
    closePhoneInspection,
    openNotes,
  } = useWorkspacePage();
  if (phone && phoneInspection && page === 'inspect') {
    const returnToRecap = !context.back || context.bedId === phoneInspection.bedId;
    return (
      <>
        <PageHeader
          title={context.title ?? (gardenView === 'seedbed' ? t('seedbed.title') : metadata.name)}
          subtitle={context.title ? metadata.name : undefined}
          back={{
            label: t(returnToRecap ? 'phone.backToRecap' : 'editor.backGarden'),
            disabled: busy || context.disabled,
            onClick: returnToRecap ? closePhoneInspection : context.back!,
          }}
          actions={
            <>
              <ThemeToggle />
              <WorkspaceNav
                user={user}
                phoneMenu
                onChooseGardens={chooseGardens}
                onOpenCalendar={openCalendarFromMenu}
              />
            </>
          }
        />
        {feedback}
      </>
    );
  }
  const choosingDraft = page === 'drafts' && !correction && (chooserOpen || !draft);
  const showDraftControls = page === 'drafts' && !correction && !!draft && !draftPicker;
  const activeGardenDraft = page === 'drafts' && !correction && !choosingDraft && !context.back ? draft : undefined;
  const subtitle = activeGardenDraft
    ? t('workspace.draftHeader', {
        name: activeGardenDraft.title,
        date: formatDraftDate(activeGardenDraft.createdAt, locale),
      })
    : correction
      ? t('workspace.correcting', { date: correction.event.date })
      : page === 'drafts'
        ? choosingDraft
          ? phoneBedEdit?.name
          : draft && context.title
            ? `${metadata.name} · ${draft.title}`
            : metadata.name
        : inspection.kind === 'planned'
          ? `${t('timeline.planned', { date: inspection.date })} · ${inspection.task.title}`
          : t(inspection.date === dayKey() ? 'workspace.current' : 'workspace.past', { date: inspection.date });
  const title =
    context.title ??
    correction?.event.title ??
    (page === 'drafts' && !choosingDraft ? draft?.title : undefined) ??
    metadata.name;
  const subtitleParts = correction ? [subtitle, context.subtitle] : [context.subtitle, subtitle];
  const back = context.back;
  const noteScope: NoteTarget | undefined =
    gardenView === 'seedbed' ? { kind: 'seedbed' } : context.bedId ? context.noteTarget : undefined;
  const noteTarget = context.noteTarget ?? noteScope;
  return (
    <>
      <WorkspaceHeader
        phone={phone}
        draftPicker={draftPicker}
        correction={!!correction}
        bed={!!context.back}
        title={title}
        subtitle={subtitleParts.filter(Boolean).join(' · ') || undefined}
        status={context.status}
        focusKey={context.focusKey}
        backLabel={
          context.backLabel ??
          (phone && page === 'drafts'
            ? t(acting ? 'workspace.backDraft' : phoneBedEdit ? 'phone.backToBedRecap' : 'phone.backToRecap')
            : undefined)
        }
        page={page}
        onPage={(next) => {
          if (next !== page)
            changePage(next, context.bedId && context.title ? { id: context.bedId, name: context.title } : undefined);
        }}
        view={gardenView}
        onView={changeGardenView}
        viewBusy={page === 'inspect' && reading}
        onName={page === 'inspect' ? chooseGardens : undefined}
        onBack={
          back
            ? () => {
                if (page === 'inspect') back();
                else request(back);
              }
            : phone && page === 'drafts'
              ? backFromPhoneDraft
              : chooseGardens
        }
        onPlan={page === 'drafts' && !correction ? () => beginPlan(context.bedId) : undefined}
        planDisabled={!draft || !!chooserOpen || acting}
        onDraftActions={showDraftControls ? openDraftActions : undefined}
        onChooseDraft={showDraftControls ? () => openDraftPicker(context.bedId) : undefined}
        onNotes={correction ? undefined : () => openNotes({ target: noteScope, defaultTarget: noteTarget })}
        notesDisabled={!workLoaded || workError || reading || acting}
        actions={context.actions}
        busy={busy || context.disabled}
        user={user}
        onChooseGardens={chooseGardens}
        onOpenCalendar={openCalendarFromMenu}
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
