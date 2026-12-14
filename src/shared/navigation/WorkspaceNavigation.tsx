import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { FormEvent, ReactNode, RefObject } from 'react';

import type { AppUser } from '@/shared/account/appUser';
import { useLatest } from '@/shared/hooks/useLatest';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import type { SheetPanel } from '@/shared/ui/Sheet';
import { Sheet } from '@/shared/ui/Sheet';

import { createLeaveGuards } from './leaveGuards';
import type { LeaveGuard } from './leaveGuards';
import { ScreenNavigationScope } from './ScreenNavigationScope';
import { WorkspaceHelp, useWorkspaceHelp } from './WorkspaceHelp';
import { WorkspacePanelsScope } from './WorkspacePanelsScope';

export type Destination = 'gardens' | 'catalogue' | 'calendar';
const subscribeToNothing = () => () => {};

type Navigation = {
  destination: Destination;
  calendarAvailable: boolean;
  navigate: (destination: Destination, leaveScreen?: () => void) => void;
  request: (action: () => void) => void;
  register: (guard: LeaveGuard) => () => void;
  suspended: boolean;
  user?: AppUser;
  registerBeforeSignOut: (callback: () => Promise<string | null>) => () => void;
  beforeSignOut: () => Promise<string | null>;
};

const Context = createContext<Navigation | null>(null);
export const useWorkspaceNavigation = (): Navigation | null => useContext(Context);

export function WorkspaceNavigation({
  destination,
  onNavigate,
  children,
  user,
  calendarAvailable = false,
}: {
  destination: Destination;
  onNavigate: (next: Destination) => void;
  children: ReactNode;
  user?: AppUser;
  calendarAvailable?: boolean;
}) {
  const { t } = useI18n();
  const [guards] = useState(createLeaveGuards);
  const previous = useRef(destination);
  useLayoutEffect(() => {
    if (previous.current === destination) return;
    previous.current = destination;
    const heading = [...document.querySelectorAll<HTMLElement>(`[data-workspace-screen="${destination}"] h1`)].find(
      (element) => !element.closest('[hidden], [inert]'),
    );
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [destination]);
  const applyingIntent = useRef(false);
  const [intent, setIntent] = useState<{ action: () => void }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const signOutChecks = useRef<(() => Promise<string | null>)[]>([]);
  const registerBeforeSignOut = useCallback((callback: () => Promise<string | null>) => {
    signOutChecks.current.push(callback);
    return () => {
      signOutChecks.current = signOutChecks.current.filter((item) => item !== callback);
    };
  }, []);
  async function beforeSignOut() {
    if (guards.active()) return t('translation.signoutDraft');
    for (const check of signOutChecks.current.slice().reverse()) {
      const problem = await check();
      if (problem) return problem;
    }
    return null;
  }
  const request = useCallback(
    (action: () => void) => {
      if (guards.active() && !applyingIntent.current) {
        setError('');
        setIntent({ action });
      } else action();
    },
    [guards],
  );
  // The prompt follows the guard while it is open. The rest of the time a form registers
  // without the workspace rendering again.
  const guard = useSyncExternalStore(intent ? guards.subscribe : subscribeToNothing, guards.active);
  async function leave({ save }: { save: boolean }) {
    const guard = guards.active();
    if (!intent || saving || guard?.pending || (save && guard?.saveUnavailable)) return;
    setSaving(true);
    setError('');
    try {
      if (save && guard && !(await guard.save())) {
        setError(t('translation.leaveFailed'));
        return;
      }
      if (!save) guard?.discard();
      const action = intent.action;
      setIntent(undefined);
      applyingIntent.current = true;
      try {
        action();
      } finally {
        applyingIntent.current = false;
      }
    } catch {
      setError(t('translation.saveFailed'));
    } finally {
      setSaving(false);
    }
  }
  return (
    <Context
      value={{
        destination,
        calendarAvailable,
        navigate: (next, leaveScreen) =>
          request(() => {
            leaveScreen?.();
            onNavigate(next);
          }),
        request,
        register: guards.register,
        suspended: !!intent,
        user,
        registerBeforeSignOut,
        beforeSignOut,
      }}
    >
      <WorkspaceHelp>{children}</WorkspaceHelp>
      {intent && (
        <Sheet title={t('translation.unsavedTitle')} dismissible={!saving} onClose={() => setIntent(undefined)}>
          <div className="space-y-3">
            <p>{guard?.saveUnavailable ?? guard?.help ?? t('translation.leaveHelp')}</p>
            {error && <p role="alert">{error}</p>}
            <Button
              disabled={saving || guard?.pending || !!guard?.saveUnavailable}
              onClick={() => void leave({ save: true })}
            >
              {t('translation.saveLeave')}
            </Button>
            <Button variant="danger" disabled={saving || guard?.pending} onClick={() => void leave({ save: false })}>
              {t('translation.discardLeave')}
            </Button>
            <Button variant="secondary" disabled={saving} onClick={() => setIntent(undefined)}>
              {t('translation.stay')}
            </Button>
          </div>
        </Sheet>
      )}
    </Context>
  );
}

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

export function useWorkspaceBeforeSignOut(check: () => Promise<string | null>): void {
  const register = useWorkspaceNavigation()?.registerBeforeSignOut;
  const latest = useLatest(check);
  useLayoutEffect(() => register?.(() => latest.current()), [register, latest]);
}

// What a form tells the leave guard, so that leaving with changes asks to save, discard or stay.
type FormLeave = {
  dirty: boolean;
  /** True while the form is saving. */
  pending?: boolean;
  submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean | void>;
  discard: () => void;
  /** Why the form cannot be saved now. The leave prompt shows it and turns Save off. */
  saveUnavailable?: string;
  /** Whether the browser checks the fields before a save from the leave prompt. On unless false. */
  validateForm?: boolean;
  /** Shown in the leave prompt in place of the general explanation. */
  help?: string;
};

/** Registers the form's own save, so that leaving shares its validation and its error handling. */
export function useFormLeave({
  dirty,
  pending = false,
  submit,
  discard,
  saveUnavailable,
  validateForm = true,
  help,
}: FormLeave): RefObject<HTMLFormElement | null> {
  const navigation = useWorkspaceNavigation();
  const form = useRef<HTMLFormElement>(null);
  const latest = useLatest({ submit, discard, pending });
  const register = navigation?.register;
  useLayoutEffect(() => {
    if (!register || !dirty) return;
    return register({
      pending,
      saveUnavailable,
      help,
      discard: () => latest.current.discard(),
      save: async () => {
        if (latest.current.pending || (validateForm && !form.current?.reportValidity())) return false;
        return (await latest.current.submit({ preventDefault() {} } as FormEvent<HTMLFormElement>)) === true;
      },
    });
  }, [register, latest, dirty, pending, saveUnavailable, validateForm, help]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return form;
}

export function WorkspaceBack({ onBack, children }: { onBack: () => void; children: string }) {
  const navigation = useWorkspaceNavigation();
  return <BackButton label={children} onClick={() => (navigation ? navigation.request(onBack) : onBack())} />;
}

export function useGuardedBack(onBack: () => void): () => void {
  const navigation = useWorkspaceNavigation();
  return () => (navigation ? navigation.request(onBack) : onBack());
}
