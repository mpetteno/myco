import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { PageHeader } from '../../shared/ui/PageHeader';
import type { GardenWorkspacePage } from './gardenTimeline';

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
  onName?: () => void;
  chooserOpen?: boolean;
  onBack: () => void;
  actions?: ReactNode;
  menu: ReactNode;
  busy?: boolean;
  correction?: boolean;
  bed?: boolean;
  focusKey?: string;
  backLabel?: string;
};

export function WorkspaceHeader({ title, subtitle, status, page, onPage, onName, chooserOpen, onBack, actions, menu,
  busy = false, correction = false, bed = false, focusKey, backLabel }: Props) {
  const { t } = useI18n();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focusKey && !heading.current?.closest('[hidden], [inert]')) heading.current?.focus({ preventScroll: true });
  }, [focusKey]);

  if (bed) return <PageHeader title={title} subtitle={subtitle} status={status} stackActions headingRef={heading}
    tone={correction ? 'draft' : 'default'} back={{ label: backLabel ?? t('editor.backGarden'), onClick: onBack, disabled: busy }}
    actions={<>{actions}{menu}</>} />;

  const name = <><span title={title} className="block truncate text-base leading-6 font-semibold max-[379px]:line-clamp-2 max-[379px]:leading-5 max-[379px]:whitespace-normal max-[379px]:wrap-anywhere">{title}{onName && ' ▾'}</span>
    {subtitle && <span title={subtitle} className="block truncate text-xs leading-4 text-stone-600 dark:text-stone-400">{subtitle}</span>}</>;

  return <header data-editor-mode={correction ? 'correction' : undefined} data-page-header
    className="flex min-h-18 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-stone-200 bg-white px-2 py-1.5 max-[359px]:gap-x-1 sm:flex-nowrap sm:px-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] dark:border-stone-800 dark:bg-stone-900">
    <h1 ref={heading} tabIndex={-1} className="order-first w-full min-w-0 text-left font-normal focus:outline-none sm:order-none sm:w-auto sm:flex-1 md:col-start-2 md:row-start-1 md:text-center">
      {onName ? <button type="button" disabled={busy} onClick={onName}
        aria-label={page === 'drafts' ? t('workspace.chooseDraft') : t('editor.chooseGarden', { name: title })}
        aria-expanded={page === 'drafts' ? chooserOpen : undefined} aria-haspopup={page === 'inspect' ? 'dialog' : undefined}
        className="min-h-11 max-w-full cursor-pointer rounded-lg px-1 text-left hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 md:text-center dark:hover:bg-stone-800">{name}</button> : name}
    </h1>
    <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-none md:col-start-1 md:row-start-1">
      <span className="hidden text-base font-semibold text-green-800 lg:block dark:text-green-400">Myco</span>
      <nav aria-label={t('workspace.pages')} className="inline-grid shrink-0 grid-cols-2 gap-0.5 rounded-xl border border-stone-200 bg-stone-50 p-0.5 dark:border-stone-700 dark:bg-stone-950">
        {(['inspect', 'drafts'] as const).map(value => <button key={value} type="button" disabled={busy}
          aria-current={page === value ? 'page' : undefined} onClick={() => onPage(value)}
          className="min-h-11 min-w-11 cursor-pointer rounded-lg px-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 max-[359px]:px-0.5 aria-[current=page]:bg-green-800 aria-[current=page]:text-white sm:min-w-20 sm:px-3 sm:text-sm dark:text-stone-200 dark:hover:bg-stone-800 dark:aria-[current=page]:bg-green-500 dark:aria-[current=page]:text-green-950">
          {t(value === 'inspect' ? 'workspace.garden' : 'workspace.drafts')}
        </button>)}
      </nav>
    </div>
    <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-2 md:col-start-3 md:row-start-1">{actions}{menu}</div>
  </header>;
}
