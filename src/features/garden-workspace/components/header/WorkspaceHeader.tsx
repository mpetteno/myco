import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { NoteTarget } from '@/domain/notes/noteModel';
import type { GardenWorkspacePage, GardenWorkspaceView } from '@/features/gardens/utils/workspaceSession';
import type { AppUser } from '@/shared/account/appUser';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Sheet } from '@/shared/ui/Sheet';

export type EditorHeaderContext = {
  title?: string;
  subtitle?: string;
  status?: ReactNode;
  focusKey?: string;
  bedId?: string;
  noteTarget?: NoteTarget;
  disabled?: boolean;
  backLabel?: string;
  back?: () => void;
  actions?: ReactNode;
};

export type EditorHeaderRenderer = (context: EditorHeaderContext) => ReactNode;

type Props = {
  title: string;
  subtitle?: string;
  status?: ReactNode;
  page: GardenWorkspacePage;
  onPage: (page: GardenWorkspacePage) => void;
  view: GardenWorkspaceView;
  onView: (view: GardenWorkspaceView) => void;
  onName?: () => void;
  onBack: () => void;
  onOpenCalendar: () => void;
  onChooseGardens?: () => void;
  onNotes?: () => void;
  notesDisabled?: boolean;
  actions?: ReactNode;
  onPlan?: () => void;
  planDisabled?: boolean;
  onDraftActions?: () => void;
  onChooseDraft?: () => void;
  user: AppUser;
  busy?: boolean;
  viewBusy?: boolean;
  correction?: boolean;
  bed?: boolean;
  focusKey?: string;
  backLabel?: string;
  phone?: boolean;
  draftPicker?: boolean;
};

function Chevron() {
  return (
    <svg
      aria-hidden="true"
      className="shrink-0"
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

export function WorkspaceHeader({
  title,
  subtitle,
  status,
  page,
  onPage,
  view,
  onView,
  onName,
  onBack,
  onOpenCalendar,
  onChooseGardens,
  onNotes,
  notesDisabled,
  actions,
  onPlan,
  planDisabled,
  onDraftActions,
  onChooseDraft,
  user,
  busy = false,
  viewBusy = false,
  correction = false,
  bed = false,
  focusKey,
  backLabel,
  phone,
  draftPicker = false,
}: Props) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const showTools = !draftPicker && (!correction || !!actions);
  const placeStateBesideTitle = page === 'drafts' && !correction;
  useEffect(() => {
    if (focusKey && !heading.current?.closest('[hidden], [inert]')) heading.current?.focus({ preventScroll: true });
  }, [focusKey]);

  const planAction = onPlan && (
    <button
      type="button"
      disabled={busy || planDisabled}
      onClick={onPlan}
      className="inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-green-800 px-2 text-sm font-medium whitespace-nowrap text-white hover:bg-green-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
    >
      {t('timeline.plan')}
    </button>
  );
  const draftControls = [
    { label: 'workspace.draftActions', onClick: onDraftActions },
    { label: 'workspace.chooseDraft', onClick: onChooseDraft },
  ] as const;
  const draftButtons = draftControls.map(
    ({ label, onClick }) =>
      onClick && (
        <button
          key={label}
          type="button"
          disabled={busy || planDisabled}
          onClick={onClick}
          aria-haspopup={label === 'workspace.chooseDraft' ? undefined : 'dialog'}
          className="inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-stone-200 px-2 text-sm font-medium whitespace-nowrap hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 dark:border-stone-700 dark:hover:bg-stone-800"
        >
          {t(label)}
        </button>
      ),
  );
  const actualState = t('workspace.actualState');
  const drafts = t('workspace.drafts');
  const stateSelector = (
    <label className="relative inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg border border-stone-200 bg-stone-50 px-1.5 text-xs font-medium whitespace-nowrap text-stone-800 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-green-600 hover:border-stone-400 has-disabled:opacity-50 max-[359px]:px-1 max-[359px]:text-[11px] sm:gap-1 sm:px-2 sm:text-sm dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:hover:border-stone-500">
      <span aria-hidden="true">{page === 'inspect' ? actualState : drafts}</span>
      <Chevron />
      <select
        aria-label={t('workspace.pages')}
        value={page}
        disabled={busy}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
        onChange={(event) => {
          setToolsOpen(false);
          onPage(event.target.value === 'drafts' ? 'drafts' : 'inspect');
        }}
      >
        <option value="inspect">{actualState}</option>
        <option value="drafts">{drafts}</option>
      </select>
    </label>
  );
  const notesAction = onNotes && (
    <button
      type="button"
      disabled={busy || notesDisabled}
      onClick={() => {
        setToolsOpen(false);
        onNotes();
      }}
      className="min-h-11 shrink-0 cursor-pointer rounded-lg border border-stone-200 px-2 text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800"
    >
      {t('notes.title')}
    </button>
  );
  const viewSelector = !correction && page === 'inspect' && (
    <div
      role="group"
      aria-label={t('seedbed.views')}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-stone-200 bg-stone-50 p-0.5 whitespace-nowrap max-[359px]:p-px dark:border-stone-700 dark:bg-stone-950"
    >
      {(['layout', 'seedbed'] as const).map((value) => (
        <button
          key={value}
          type="button"
          disabled={busy || viewBusy}
          aria-pressed={view === value}
          onClick={() => {
            setToolsOpen(false);
            onView(value);
          }}
          className="min-h-11 min-w-11 cursor-pointer rounded-lg px-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 aria-pressed:bg-green-800 aria-pressed:text-white max-[359px]:px-1 max-[359px]:text-[11px] sm:px-3 sm:text-sm dark:text-stone-200 dark:hover:bg-stone-800 dark:aria-pressed:bg-green-500 dark:aria-pressed:text-green-950"
        >
          {t(value === 'layout' ? 'seedbed.layout' : 'seedbed.title')}
        </button>
      ))}
    </div>
  );
  const name = (
    <span className="min-w-0">
      <span title={title} className="block truncate text-sm leading-5 font-semibold sm:text-base sm:leading-6">
        {title}
      </span>
      {subtitle && (
        <span title={subtitle} className="block truncate text-xs leading-4 text-stone-600 dark:text-stone-400">
          {subtitle}
        </span>
      )}
    </span>
  );

  if (phone)
    return (
      <>
        <PageHeader
          title={title}
          headingRef={heading}
          titleControl={placeStateBesideTitle ? stateSelector : undefined}
          tone={correction ? 'draft' : 'default'}
          back={{ label: backLabel ?? t('editor.backGarden'), onClick: onBack, disabled: busy }}
          actions={
            <>
              <ThemeToggle />
              <WorkspaceNav
                user={user}
                phoneMenu
                onChooseGardens={onChooseGardens}
                onOpenCalendar={onOpenCalendar}
                calendarDisabled={busy}
              />
            </>
          }
        />
        <div className="phone-editor-controls">
          {planAction ?? notesAction}
          {draftButtons}
          {showTools && (
            <Button
              variant="secondary"
              width="auto"
              disabled={busy}
              aria-haspopup="dialog"
              onClick={() => setToolsOpen(true)}
            >
              {t('phone.tools')}
            </Button>
          )}
          {status && <div className="min-w-0 text-sm">{status}</div>}
        </div>
        {showTools && toolsOpen && (
          <Sheet title={t('phone.tools')} onClose={() => setToolsOpen(false)}>
            <div className="grid justify-items-start gap-3">
              {subtitle && <p className={`text-sm break-words ${subduedText}`}>{subtitle}</p>}
              {onName && (
                <Button
                  variant="secondary"
                  width="auto"
                  disabled={busy}
                  onClick={() => {
                    setToolsOpen(false);
                    onName();
                  }}
                >
                  {t('editor.chooseGardenTitle')}
                </Button>
              )}
              {!bed && viewSelector}
              {!correction && !placeStateBesideTitle && stateSelector}
              {planAction && notesAction}
              {actions}
            </div>
          </Sheet>
        )}
      </>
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
      <WorkspaceNav
        user={user}
        compactActions={headerActions}
        onOpenCalendar={onOpenCalendar}
        calendarDisabled={busy}
      />
    </>
  );

  if (bed)
    return (
      <PageHeader
        title={title}
        subtitle={subtitle}
        status={status}
        stackActions={onChooseDraft ? 'xl' : 'sm'}
        headingRef={heading}
        titleControl={placeStateBesideTitle ? stateSelector : undefined}
        tone={correction ? 'draft' : 'default'}
        back={{ label: backLabel ?? t('editor.backGarden'), onClick: onBack, disabled: busy }}
        actions={
          correction ? (
            <>
              {headerActions}
              <WorkspaceNav user={user} onOpenCalendar={onOpenCalendar} calendarDisabled={busy} />
            </>
          ) : (
            <>
              {!placeStateBesideTitle && stateSelector}
              {planAction}
              {draftButtons}
              {notesAction}
              {compactActions}
            </>
          )
        }
      />
    );

  return (
    <header
      data-editor-mode={correction ? 'correction' : undefined}
      data-page-header
      className="grid min-h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 border-b border-stone-200 bg-white px-2 py-1.5 max-[359px]:gap-0.5 max-[359px]:px-1 sm:gap-2 sm:px-4 dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2 lg:gap-4">
        <span className="hidden shrink-0 text-base font-semibold text-green-800 lg:block dark:text-green-400">
          Myco
        </span>
        <h1 ref={heading} tabIndex={-1} className="min-w-0 text-left font-normal focus:outline-none">
          {onName ? (
            <button
              type="button"
              disabled={busy}
              onClick={onName}
              title={title}
              aria-label={t('editor.chooseGarden', { name: title })}
              aria-haspopup="dialog"
              className="flex min-h-11 max-w-full cursor-pointer items-center gap-1 rounded-lg px-1 text-left hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 max-[359px]:min-w-11 max-[359px]:justify-center max-[359px]:px-0 dark:hover:bg-stone-800"
            >
              <span className="min-w-0 max-[359px]:hidden">{name}</span>
              <svg
                aria-hidden="true"
                className="hidden shrink-0 max-[359px]:block"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <path d="M8 8v8m4-8v8m4-8v8" />
              </svg>
              <Chevron />
            </button>
          ) : (
            name
          )}
        </h1>
        {placeStateBesideTitle && stateSelector}
        {viewSelector}
      </div>
      <div
        className={`flex items-center gap-1 justify-self-end sm:gap-2 ${
          onChooseDraft
            ? 'col-span-2 min-w-0 flex-wrap justify-end xl:col-span-1'
            : onPlan || onNotes
              ? 'col-span-2 sm:col-span-1'
              : ''
        }`}
      >
        {!placeStateBesideTitle && stateSelector}
        {planAction}
        {draftButtons}
        {notesAction}
        {compactActions}
      </div>
    </header>
  );
}
