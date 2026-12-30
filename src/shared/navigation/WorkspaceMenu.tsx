import { useContext, useRef, useState } from 'react';

import { useSession } from '@/shared/account/SessionProvider';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useShortcutsList } from '@/shared/keyboard/KeyboardShortcuts';
import { ThemeOptions } from '@/shared/theme/ThemeOptions';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { SheetPanelScope } from './SheetMenuScope';
import { TodaysWorkOpenerScope } from './TodaysWorkOpenerScope';
import { useWorkspaceMenuActions } from './useWorkspaceMenuActions';
import type { WorkspaceMenuOptions } from './useWorkspaceMenuActions';
import { menuDestinations } from './workspaceNavigationContext';
import { WorkspacePanelsScope } from './WorkspacePanelsScope';

type Props = WorkspaceMenuOptions & {
  calendarDisabled?: boolean;
  /** On a narrow window the button shows dots, as the header around it has no room for the word. */
  compact?: boolean;
  disabled?: boolean;
};

export function WorkspaceMenu({
  calendarDisabled,
  compact = false,
  disabled,
  phoneMenu = false,
  ...options
}: Props = {}) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const AccountPanel = useContext(WorkspacePanelsScope)?.Account;
  const showShortcuts = useShortcutsList();
  const showTodaysWork = useContext(TodaysWorkOpenerScope);
  const menu = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const { navigation, help, currentPanel, calendarOffered, goTo, openCalendar, openHelp } = useWorkspaceMenuActions(
    { ...options, phoneMenu },
    menu,
  );
  // Account is offered to whoever is signed in and past the forced password change. On the pages
  // before the workspace, which go nowhere, the menu is there only for Help.
  const session = useSession();
  const accountOffered = typeof session !== 'string' && !session.user.mustChangePassword;
  if (!navigation.destination && !accountOffered && !help) return null;
  const title = t('menu.title');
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
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        className="inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-40 in-data-phone-top-row:min-h-[44px] in-data-phone-top-row:min-w-[44px] dark:hover:bg-stone-800"
        onClick={() => setOpen(true)}
      >
        <MenuButtonContent compact={compact} label={title} />
      </button>
      {open && (
        <Sheet title={title} onClose={() => setOpen(false)}>
          <nav
            aria-label={t('menu.navigation')}
            className={phoneLayout ? 'grid gap-2 [&>button]:text-left' : 'space-y-2'}
          >
            {navigation.destination &&
              menuDestinations.map((destination) => (
                <Button
                  key={destination}
                  variant="secondary"
                  aria-current={navigation.destination === destination ? 'page' : undefined}
                  onClick={choose(() => goTo(destination))}
                >
                  {destination === 'gardens' ? t('gardens.title') : t('catalogue.title')}
                </Button>
              ))}
            {calendarOffered && (
              <Button
                variant="secondary"
                disabled={calendarDisabled}
                aria-current={navigation.destination === 'calendar' ? 'page' : undefined}
                onClick={choose(openCalendar)}
              >
                {t('editor.calendar')}
              </Button>
            )}
            {showTodaysWork && (
              <Button variant="secondary" onClick={choose(showTodaysWork)}>
                {t('menu.todaysWork')}
              </Button>
            )}
            {help && (
              <Button
                variant="secondary"
                aria-current={currentPanel === 'help' ? 'page' : undefined}
                onClick={choose(openHelp)}
              >
                {t('guide.open')}
              </Button>
            )}
            {showShortcuts && (
              <Button variant="secondary" onClick={choose(showShortcuts)}>
                {t('shortcuts.title')}
              </Button>
            )}
            {accountOffered && AccountPanel && (
              <Button
                variant="secondary"
                aria-current={currentPanel === 'account' ? 'page' : undefined}
                onClick={choose(() => {
                  if (currentPanel !== 'account') setAccountOpen(true);
                })}
              >
                {t('account.title')}
              </Button>
            )}
          </nav>
          <div className="mt-4 border-t border-stone-200 pt-4 dark:border-stone-700">
            <ThemeOptions />
          </div>
        </Sheet>
      )}
      {accountOpen && accountOffered && AccountPanel && (
        <SheetPanelScope value="account">
          <Sheet full title={t('account.title')} dismissible={!accountBusy} onClose={() => setAccountOpen(false)}>
            <AccountPanel onBusy={setAccountBusy} />
          </Sheet>
        </SheetPanelScope>
      )}
    </>
  );
}

// Three dots on a phone; dots or the word Menu by width when the header asks for it.
function MenuButtonContent({ compact, label }: { compact: boolean; label: string }) {
  const phoneLayout = usePhoneLayout();
  if (phoneLayout) return <MenuDots />;
  if (!compact) return label;
  return (
    <>
      <MenuDots className="mx-auto md:hidden" />
      <span className="hidden md:inline">{label}</span>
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
