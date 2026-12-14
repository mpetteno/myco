import { useContext, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import type { AppUser } from '@/shared/account/appUser';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import type { SheetPanel } from '@/shared/ui/Sheet';
import { Sheet } from '@/shared/ui/Sheet';

import { ScreenNavigationScope } from './ScreenNavigationScope';
import { useWorkspaceHelp } from './WorkspaceHelp';
import { useWorkspaceNavigation } from './workspaceNavigationContext';
import { WorkspacePanelsScope } from './WorkspacePanelsScope';

export function WorkspaceNav({
  user: suppliedUser,
  beforeSignOut,
  onChooseGardens,
  onOpenCalendar,
  calendarDisabled,
  compactActions,
  phoneMenu = false,
  beforeNavigate,
  disabled,
  currentPanel,
}: {
  user?: AppUser;
  beforeSignOut?: () => Promise<string | null>;
  onChooseGardens?: () => void;
  onOpenCalendar?: () => void;
  calendarDisabled?: boolean;
  compactActions?: ReactNode;
  disabled?: boolean;
  beforeNavigate?: () => boolean;
  phoneMenu?: boolean;
  currentPanel?: SheetPanel;
} = {}) {
  const { t } = useI18n();
  const navigation = useWorkspaceNavigation();
  const phone = usePhoneLayout();
  const help = useWorkspaceHelp();
  const AccountPanel = useContext(WorkspacePanelsScope)?.Account;
  const screen = useContext(ScreenNavigationScope);
  const menu = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const user = suppliedUser ?? navigation?.user;
  if (!navigation && !user && !(phone && help)) return null;
  const menuLabel = t(phone ? 'phone.more' : 'workspace.menu');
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
        {phone ? (
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="19" cy="12" r="1.5" />
          </svg>
        ) : compactActions ? (
          <>
            <svg
              aria-hidden="true"
              className="mx-auto md:hidden"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <circle cx="5" cy="12" r="1.5" />
              <circle cx="12" cy="12" r="1.5" />
              <circle cx="19" cy="12" r="1.5" />
            </svg>
            <span className="hidden md:inline">{t('workspace.menu')}</span>
          </>
        ) : (
          menuLabel
        )}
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
                  onClick={() => {
                    setOpen(false);
                    if (navigation.destination !== destination) {
                      if (beforeNavigate?.() !== false) navigation.navigate(destination, screen?.leave);
                    } else if (
                      phoneMenu &&
                      destination === 'gardens' &&
                      onChooseGardens &&
                      beforeNavigate?.() !== false
                    ) {
                      navigation.request(() => {
                        screen?.leave();
                        onChooseGardens();
                      });
                    } else if (screen) navigation.request(screen.leave);
                  }}
                >
                  {destination === 'gardens' ? t('workspace.gardens') : t('catalogue.title')}
                </Button>
              ))}
            {!navigation && onChooseGardens && (
              <Button
                variant="secondary"
                onClick={() => {
                  setOpen(false);
                  if (beforeNavigate?.() !== false) onChooseGardens();
                }}
              >
                {t('workspace.yourGardens')}
              </Button>
            )}
            {(onOpenCalendar || navigation?.calendarAvailable) && (
              <Button
                variant="secondary"
                disabled={calendarDisabled}
                aria-current={navigation?.destination === 'calendar' ? 'page' : undefined}
                onClick={() => {
                  setOpen(false);
                  if (beforeNavigate?.() === false) return;
                  if (navigation?.destination === 'calendar') {
                    if (screen) navigation.request(screen.leave);
                    return;
                  }
                  if (!onOpenCalendar) navigation?.navigate('calendar', screen?.leave);
                  else if (navigation)
                    navigation.request(() => {
                      screen?.leave();
                      onOpenCalendar();
                    });
                  else onOpenCalendar();
                }}
              >
                {t('editor.calendar')}
              </Button>
            )}
            {help && (
              <Button
                variant="secondary"
                aria-current={currentPanel === 'help' ? 'page' : undefined}
                onClick={() => {
                  setOpen(false);
                  if (menu.current && currentPanel !== 'help') help.openFrom(menu.current, screen);
                }}
              >
                {t('language.helpAction')}
              </Button>
            )}
            {user && AccountPanel && (
              <Button
                variant="secondary"
                aria-current={currentPanel === 'account' ? 'page' : undefined}
                onClick={() => {
                  setOpen(false);
                  if (currentPanel !== 'account') setAccountOpen(true);
                }}
              >
                {t('language.account')}
              </Button>
            )}
          </nav>
        </Sheet>
      )}
      {accountOpen && user && AccountPanel && (
        <Sheet phoneFull currentPanel="account" title={t('language.account')} onClose={() => setAccountOpen(false)}>
          <AccountPanel user={user} beforeSignOut={beforeSignOut ?? navigation?.beforeSignOut} />
        </Sheet>
      )}
    </>
  );
}
