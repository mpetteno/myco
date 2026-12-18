import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';

import { useLeaveCheck } from './AddressProvider';
import { askedGuards, createLeaveGuards, nextGuard } from './leaveGuards';
import { WorkspaceHelp } from './WorkspaceHelp';
import {
  type Destination,
  type Navigation,
  type ScreenLeaveCheck,
  WorkspaceNavigationContext,
} from './workspaceNavigationContext';

const noneAnswered: ReadonlySet<string> = new Set();

export function WorkspaceNavigation({
  destination,
  onNavigate,
  children,
  calendarAvailable = false,
}: {
  destination: Destination;
  onNavigate: (next: Destination) => void;
  children: ReactNode;
  calendarAvailable?: boolean;
}) {
  // The React Compiler cannot compile this: a `try` with `finally` and a `try` without `catch`.
  'use no memo';
  const { t } = useI18n();
  const [guards] = useState(createLeaveGuards);
  const previous = useRef(destination);
  const applyingIntent = useRef(false);
  // What the person asked to do. The forms inside `within` are asked about first; without it, all of them.
  const [intent, setIntent] = useState<{ action: () => void; within?: Element | null }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // The forms already saved or discarded while this leave is asked, by guard key.
  const [answered, setAnswered] = useState<ReadonlySet<string>>(noneAnswered);
  const signOutChecks = useRef<(() => Promise<string | null>)[]>([]);
  const leaveChecks = useRef<ScreenLeaveCheck[]>([]);
  // The prompt follows the guards while it is open. The rest of the time a form registers
  // without the workspace rendering again.
  const registered = useSyncExternalStore(intent ? guards.subscribe : subscribeToNothing, guards.list);
  const guard = nextGuard(askedGuards(registered, intent?.within), answered);
  const registerBeforeSignOut = useCallback((callback: () => Promise<string | null>) => {
    signOutChecks.current.push(callback);
    return () => {
      signOutChecks.current = signOutChecks.current.filter((item) => item !== callback);
    };
  }, []);
  const registerLeaveCheck = useCallback((check: ScreenLeaveCheck) => {
    leaveChecks.current.push(check);
    return () => {
      leaveChecks.current = leaveChecks.current.filter((item) => item !== check);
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
    (action: () => void, within?: Element | null) => {
      if (askedGuards(guards.list(), within).length && !applyingIntent.current) {
        setError('');
        setAnswered(noneAnswered);
        setIntent({ action, within });
      } else action();
    },
    [guards],
  );
  // The browser's Back or Forward: a form with changes is asked about first, and the move waits
  // for the leave prompt; then the screens' checks, the last added first, and one may hold it.
  useLeaveCheck((go, to) => {
    const screensAllow = () =>
      leaveChecks.current
        .slice()
        .reverse()
        .every((check) => check(to, go));
    if (!guards.active()) return screensAllow();
    request(() => {
      if (screensAllow()) go();
    });
    return false;
  });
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
    const guard = nextGuard(askedGuards(guards.list(), intent?.within), answered);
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
      if (nextGuard(askedGuards(guards.list(), intent.within), nowAnswered)) {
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
  const navigation: Navigation = {
    destination,
    calendarAvailable,
    navigate: (next, leaveScreen) =>
      request(() => {
        leaveScreen?.();
        onNavigate(next);
      }),
    request,
    changedWithin: (within) => !!within && askedGuards(guards.list(), within).length > 0,
    register: guards.register,
    suspended: !!intent,
    registerBeforeSignOut,
    beforeSignOut,
    registerLeaveCheck,
  };
  return (
    <WorkspaceNavigationContext value={navigation}>
      <WorkspaceHelp>{children}</WorkspaceHelp>
      {intent && (
        <Sheet title={t('translation.unsavedTitle')} dismissible={!saving} onClose={() => setIntent(undefined)}>
          <div className="space-y-3">
            <p>{guard?.saveUnavailable ?? guard?.help ?? t('translation.leaveHelp')}</p>
            {error && <StatusText alert>{error}</StatusText>}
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
