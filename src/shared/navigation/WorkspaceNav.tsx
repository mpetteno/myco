import { useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { AppUser } from '@/shared/account/appUser';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { useWorkspaceMenuActions } from './useWorkspaceMenuActions';
import type { WorkspaceMenuOptions } from './useWorkspaceMenuActions';
import { WorkspacePanelsScope } from './WorkspacePanelsScope';

type Props = WorkspaceMenuOptions & {
  user?: AppUser;
  beforeSignOut?: () => Promise<string | null>;
  calendarDisabled?: boolean;
  /** Screen actions that move into the menu on a narrow screen. */
  compactActions?: ReactNode;
  disabled?: boolean;
};

export function WorkspaceNav({
  user: suppliedUser,
  beforeSignOut,
  calendarDisabled,
  compactActions,
  disabled,
  phoneMenu = false,
  ...options
}: Props = {}) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const AccountPanel = useContext(WorkspacePanelsScope)?.Account;
  const menu = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const { navigation, help, goTo, chooseGardens, openCalendar, openHelp } = useWorkspaceMenuActions(
    { ...options, phoneMenu },
    menu,
  );
  const { onChooseGardens, onOpenCalendar, currentPanel } = options;
  const user = suppliedUser ?? navigation?.user;
  if (!navigation && !user && !(phone && help)) return null;
  const menuLabel = t(phone ? 'phone.more' : 'workspace.menu');
  // Every entry closes the menu first, then acts.
  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <>
      <button
        ref={menu}
        type="button"
        aria-label={phone ? menuLabel : t('language.menu')}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-40 in-data-phone-top-row:min-h-[44px] in-data-phone-top-row:min-w-[44px] dark:hover:bg-stone-800"
        onClick={() => setOpen(true)}
      >
        <MenuButtonContent phone={phone} compact={!!compactActions} label={menuLabel} />
      </button>
      {open && (
        <Sheet title={menuLabel} onClose={() => setOpen(false)}>
          {compactActions && (
            <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-stone-200 pb-3 md:hidden dark:border-stone-700">
              {compactActions}
            </div>
          )}
          <nav
            aria-label={t('workspace.appNavigation')}
            className={phone ? 'grid gap-2 [&>button]:text-left' : 'space-y-2'}
          >
            {navigation &&
              (['gardens', 'catalogue'] as const).map((destination) => (
                <Button
                  key={destination}
                  variant="secondary"
                  aria-current={navigation.destination === destination ? 'page' : undefined}
                  onClick={choose(() => goTo(destination))}
                >
                  {destination === 'gardens' ? t('workspace.gardens') : t('catalogue.title')}
                </Button>
              ))}
            {!navigation && onChooseGardens && (
              <Button variant="secondary" onClick={choose(chooseGardens)}>
                {t('workspace.yourGardens')}
              </Button>
            )}
            {(onOpenCalendar || navigation?.calendarAvailable) && (
              <Button
                variant="secondary"
                disabled={calendarDisabled}
                aria-current={navigation?.destination === 'calendar' ? 'page' : undefined}
                onClick={choose(openCalendar)}
              >
                {t('editor.calendar')}
              </Button>
            )}
            {help && (
              <Button
                variant="secondary"
                aria-current={currentPanel === 'help' ? 'page' : undefined}
                onClick={choose(openHelp)}
              >
                {t('language.helpAction')}
              </Button>
            )}
            {user && AccountPanel && (
              <Button
                variant="secondary"
                aria-current={currentPanel === 'account' ? 'page' : undefined}
                onClick={choose(() => {
                  if (currentPanel !== 'account') setAccountOpen(true);
                })}
              >
                {t('language.account')}
              </Button>
            )}
          </nav>
        </Sheet>
      )}
      {accountOpen && user && AccountPanel && (
        <Sheet
          title={t('language.account')}
          onClose={() => setAccountOpen(false)}
          phone={{ full: true, currentPanel: 'account' }}
        >
          <AccountPanel user={user} beforeSignOut={beforeSignOut ?? navigation?.beforeSignOut} />
        </Sheet>
      )}
    </>
  );
}

// Three dots on a phone; dots or the word Menu by width when the menu also holds screen actions.
function MenuButtonContent({ phone, compact, label }: { phone: boolean; compact: boolean; label: string }) {
  const { t } = useI18n();
  if (phone) return <MenuDots />;
  if (!compact) return label;
  return (
    <>
      <MenuDots className="mx-auto md:hidden" />
      <span className="hidden md:inline">{t('workspace.menu')}</span>
    </>
  );
}

function MenuDots({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </svg>
  );
}
