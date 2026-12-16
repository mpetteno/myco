import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import type { AppUser } from '@/shared/account/appUser';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { createLeaveGuards, nextGuard } from './leaveGuards';
import { WorkspaceHelp } from './WorkspaceHelp';
import { type Destination, WorkspaceNavigationContext } from './workspaceNavigationContext';

const noneAnswered: ReadonlySet<string> = new Set();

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
  // The React Compiler cannot compile this: a `try` with `finally` and a `try` without `catch`.
  'use no memo';
  const { t } = useI18n();
  const [guards] = useState(createLeaveGuards);
  const previous = useRef(destination);
  const applyingIntent = useRef(false);
  const [intent, setIntent] = useState<{ action: () => void }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // The forms already saved or discarded while this leave is asked, by guard key.
  const [answered, setAnswered] = useState<ReadonlySet<string>>(noneAnswered);
  const signOutChecks = useRef<(() => Promise<string | null>)[]>([]);
  // The prompt follows the guards while it is open. The rest of the time a form registers
  // without the workspace rendering again.
  const registered = useSyncExternalStore(intent ? guards.subscribe : subscribeToNothing, guards.list);
  const guard = nextGuard(registered, answered);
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
        setAnswered(noneAnswered);
        setIntent({ action });
      } else action();
    },
    [guards],
  );
  useLayoutEffect(() => {
    if (previous.current === destination) return;
    previous.current = destination;
    const heading = [...document.querySelectorAll<HTMLElement>(`[data-workspace-screen="${destination}"] h1`)].find(
      (element) => !element.closest('[hidden], [inert]'),
    );
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [destination]);
  // Saves or discards the form asked about, then asks about the next one, or leaves when none is left.
  async function leave({ save }: { save: boolean }) {
    const guard = nextGuard(guards.list(), answered);
    if (!intent || saving || guard?.pending || (save && guard?.saveUnavailable)) return;
    setSaving(true);
    setError('');
    try {
      if (save && guard && !(await guard.save())) {
        setError(t('translation.leaveFailed'));
        return;
      }
      if (!save) guard?.discard();
      const nowAnswered = guard ? new Set(answered).add(guard.key) : answered;
      if (nextGuard(guards.list(), nowAnswered)) {
        setAnswered(nowAnswered);
        return;
      }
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
    <WorkspaceNavigationContext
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
    </WorkspaceNavigationContext>
  );
}

const subscribeToNothing = () => () => {};
