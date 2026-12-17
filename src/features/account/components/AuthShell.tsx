import type { CSSProperties, ReactNode } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { PageBackAction } from '@/shared/navigation/pageBackContext';
import { WorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

type AuthShellProps = {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  back?: PageBackAction;
};

export function AuthShell({ title, children, actions, back }: AuthShellProps) {
  const { t } = useI18n();
  const viewport = useVisualViewport();
  const phone = usePhoneLayout();
  const viewportStyle: CSSProperties = {
    '--auth-height': `${viewport.heightPx}px`,
    '--auth-top': `${viewport.topPx}px`,
  };

  // A phone always shows Back: one that cannot be pressed where there is nowhere to go back to.
  const phoneBack = back ?? { label: t('phone.back'), disabled: true, onClick: () => {} };

  const screen = (
    <main
      style={viewportStyle}
      className="fixed top-[var(--auth-top)] left-0 flex h-[var(--auth-height)] w-full flex-col overflow-hidden bg-stone-50 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] font-sans text-stone-900 dark:bg-stone-950 dark:text-stone-100"
    >
      <PageHeader
        back={phone && <BackButton {...phoneBack} />}
        actions={
          <>
            <ThemeToggle />
            {actions ?? (phone && <WorkspaceNav />)}
          </>
        }
      >
        <PageTitle title={title} subtitle="Myco" />
      </PageHeader>
      <div className="phone-page-scroll flex min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className={
            phone
              ? 'phone-content flex justify-center self-start'
              : 'm-auto flex w-full items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]'
          }
        >
          <section className="w-full max-w-sm space-y-6 rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 dark:border-stone-800 dark:bg-stone-900">
            {children}
          </section>
        </div>
      </div>
    </main>
  );
  return phone && !actions ? <WorkspaceHelp>{screen}</WorkspaceHelp> : screen;
}
