import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { ThemeToggle } from '../appearance/ThemeToggle';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { WorkspaceNav } from '../../shared/navigation/WorkspaceNavigation';
import { PageHeader } from '../../shared/ui/PageHeader';
import type { GardenWorkspacePage, GardenWorkspaceView } from './gardenTimeline';

export type EditorHeaderContext = {
  title?: string;
  subtitle?: string;
  status?: ReactNode;
  focusKey?: string;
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
  chooserOpen?: boolean;
  onBack: () => void;
  actions?: ReactNode;
  user: User;
  busy?: boolean;
  viewBusy?: boolean;
  correction?: boolean;
  bed?: boolean;
  focusKey?: string;
  backLabel?: string;
};

function Chevron() {
  return <svg aria-hidden="true" className="shrink-0" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="m4 6 4 4 4-4" /></svg>;
}

export function WorkspaceHeader({ title, subtitle, status, page, onPage, view, onView, onName, chooserOpen, onBack, actions, user,
  busy = false, viewBusy = false, correction = false, bed = false, focusKey, backLabel }: Props) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusKey && !heading.current?.closest('[hidden], [inert]')) heading.current?.focus({ preventScroll: true });
  }, [focusKey]);

  if (bed) return <PageHeader title={title} subtitle={subtitle} status={status} stackActions headingRef={heading}
    tone={correction ? 'draft' : 'default'} back={{ label: backLabel ?? t('editor.backGarden'), onClick: onBack, disabled: busy }}
    actions={<>{actions}<ThemeToggle /><WorkspaceNav user={user} /></>} />;

  const name = <span className="min-w-0">
    <span title={title} className="block truncate text-sm leading-5 font-semibold sm:text-base sm:leading-6">{title}</span>
    {subtitle && <span title={subtitle} className="block truncate text-xs leading-4 text-stone-600 dark:text-stone-400">{subtitle}</span>}
  </span>;
  const headerActions = <>{actions}<ThemeToggle /></>;
  const actualState = t('workspace.actualState');
  const drafts = t('workspace.drafts');

  return <header data-editor-mode={correction ? 'correction' : undefined} data-page-header
    className="grid min-h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(max-content,1fr)] items-center gap-1 border-b border-stone-200 bg-white px-2 py-1.5 max-[359px]:gap-0.5 max-[359px]:px-1 sm:gap-2 sm:px-4 dark:border-stone-800 dark:bg-stone-900">
    <div className="flex min-w-0 items-center gap-4">
      <span className="hidden shrink-0 text-base font-semibold text-green-800 lg:block dark:text-green-400">Myco</span>
      <h1 ref={heading} tabIndex={-1} className="min-w-0 text-left font-normal focus:outline-none">
        {onName ? <button type="button" disabled={busy} onClick={onName} title={title}
          aria-label={page === 'drafts' ? t('workspace.chooseDraft') : t('editor.chooseGarden', { name: title })}
          aria-expanded={page === 'drafts' ? chooserOpen : undefined} aria-haspopup={page === 'inspect' ? 'dialog' : undefined}
          className="flex min-h-11 max-w-full cursor-pointer items-center gap-1 rounded-lg px-1 text-left hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 max-[359px]:min-w-11 max-[359px]:justify-center max-[359px]:px-0 dark:hover:bg-stone-800">
          <span className="min-w-0 max-[359px]:hidden">{name}</span>
          <svg aria-hidden="true" className="hidden shrink-0 max-[359px]:block" width="18" height="18" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 8v8m4-8v8m4-8v8" />
          </svg>
          <Chevron />
        </button> : name}
      </h1>
    </div>
    <div className="flex items-center gap-1.5 whitespace-nowrap max-[359px]:gap-0.5 sm:gap-2">
      {!correction && <div role="group" aria-label={t('seedbed.views')}
        className="inline-flex items-center gap-0.5 rounded-xl border border-stone-200 bg-stone-50 p-0.5 max-[359px]:p-px dark:border-stone-700 dark:bg-stone-950">
        {(['layout', 'seedbed'] as const).map(value => <button key={value} type="button" disabled={busy || viewBusy}
          aria-pressed={view === value} onClick={() => onView(value)}
          className="min-h-11 min-w-11 cursor-pointer rounded-lg px-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 max-[359px]:px-1 max-[359px]:text-[11px] aria-pressed:bg-green-800 aria-pressed:text-white sm:px-3 sm:text-sm dark:text-stone-200 dark:hover:bg-stone-800 dark:aria-pressed:bg-green-500 dark:aria-pressed:text-green-950">
          {t(value === 'layout' ? 'seedbed.layout' : 'seedbed.title')}
        </button>)}
      </div>}
      <label className="relative inline-flex min-h-11 items-center gap-0.5 rounded-lg border border-stone-200 bg-stone-50 px-1.5 text-xs font-medium text-stone-800 hover:border-stone-400 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-green-600 has-disabled:opacity-50 max-[359px]:px-1 max-[359px]:text-[11px] sm:gap-1 sm:px-2 sm:text-sm dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:hover:border-stone-500">
        <span aria-hidden="true">{page === 'inspect' ? actualState : drafts}</span>
        <Chevron />
        <select aria-label={t('workspace.pages')} value={page} disabled={busy}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
          onChange={event => onPage(event.target.value === 'drafts' ? 'drafts' : 'inspect')}>
          <option value="inspect">{actualState}</option>
          <option value="drafts">{drafts}</option>
        </select>
      </label>
    </div>
    <div className="flex items-center justify-self-end gap-1 md:gap-2">
      <div className="hidden items-center gap-2 md:flex">{headerActions}</div>
      <WorkspaceNav user={user} compactActions={headerActions} />
    </div>
  </header>;
}
