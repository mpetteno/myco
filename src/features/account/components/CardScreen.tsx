import type { CSSProperties, ReactNode } from 'react';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import type { PageBackAction } from '@/shared/navigation/pageBackContext';
import { useTabTitle } from '@/shared/navigation/useTabTitle';
import { WorkspaceMenu } from '@/shared/navigation/WorkspaceMenu';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { Logo } from '@/shared/ui/Logo';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

type CardScreenProps = {
  title: string;
  children: ReactNode;
  /** The end of the header, in place of the menu with Help alone. */
  actions?: ReactNode;
  /** Shown on a phone. */
  back?: PageBackAction;
};

export function CardScreen({ title, children, actions, back }: CardScreenProps) {
  useTabTitle(title);
  const viewport = useVisualViewport();
  const phoneLayout = usePhoneLayout();
  useBackStep(backLevels.screen, back);
  const viewportStyle: CSSProperties = {
    '--card-height': `${viewport.heightPx}px`,
    '--card-top': `${viewport.topPx}px`,
  };

  return (
    <main
      style={viewportStyle}
      className="fixed top-(--card-top) left-0 flex h-(--card-height) w-full flex-col overflow-hidden bg-stone-50 pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] font-sans text-stone-900 dark:bg-stone-950 dark:text-stone-100"
    >
      <PageHeader
        back={
          phoneLayout ? (
            back && <BackButton {...back} />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center">
              <Logo drawing="mark" size={32} />
            </div>
          )
        }
        actions={
          <>
            <ThemeToggle />
            {actions ?? <WorkspaceMenu />}
          </>
        }
      >
        <PageTitle title={title} subtitle="Myco" />
      </PageHeader>
      <div className="phone-page-scroll flex min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className={
            phoneLayout
              ? 'phone-content flex justify-center self-start'
              : 'm-auto flex w-full items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]'
          }
        >
          <section className="w-full max-w-sm space-y-6 rounded-2xl border border-stone-200 bg-white p-6 sm:p-8 dark:border-stone-800 dark:bg-stone-900">
            <p className="flex items-center justify-center gap-3 text-3xl font-semibold text-green-800 dark:text-green-400">
              <Logo drawing="full" size={56} />
              Myco
            </p>
            {children}
          </section>
        </div>
      </div>
    </main>
  );
}
