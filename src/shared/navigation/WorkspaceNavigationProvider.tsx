import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';

import { dataError, errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { isShown } from '@/shared/ui/focusIfShown';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';

import { useLeaveCheck } from './AddressProvider';
import { askedGuards, createLeaveGuards, nextGuard } from './leaveGuards';
import { WorkspaceHelp } from './WorkspaceHelp';
import {
  type Destination,
  type Navigation,
  type LeaveAction,
  type ScreenLeaveCheck,
  WorkspaceNavigationContext,
} from './workspaceNavigationContext';

// Where the person is and how they move; or, before the workspace, nowhere.
type Places =
  | { destination: Destination; onNavigate: (next: Destination) => void }
  | { destination: null; onNavigate?: undefined };

type Props = Places & { children: ReactNode; calendarAvailable?: boolean };

const noneAnswered: ReadonlySet<string> = new Set();

/**
 * The navigation of the workspace, with the leave prompt. The pages before the workspace provide
 * one too, with no destination: their sheets and Help work as the workspace's, and they go nowhere.
 */
export function WorkspaceNavigationProvider({ destination, onNavigate, children, calendarAvailable = false }: Props) {
  const { t } = useI18n();
  const [guards] = useState(createLeaveGuards);
  const previous = useRef(destination);
  const applyingLeave = useRef(false);
  // What the person asked to do. The forms inside `within` are asked about first; without it, all of them.
  const [pendingLeave, setPendingLeave] = useState<{ action: LeaveAction; within?: Element | null; saved: boolean }>();
  // The forms already saved or discarded while this leave is asked, by guard key.
  const [answered, setAnswered] = useState<ReadonlySet<string>>(noneAnswered);
  const signOutChecks = useRef<(() => Promise<DataError | null>)[]>([]);
  const leaveChecks = useRef<ScreenLeaveCheck[]>([]);
  // The prompt follows the guards while it is open. The rest of the time a form registers
  // without the workspace rendering again.
  const registered = useSyncExternalStore(pendingLeave ? guards.subscribe : subscribeToNothing, guards.list);
  const guard = nextGuard(askedGuards(registered, pendingLeave?.within), answered);
  // The answer to the prompt that runs: Save or Discard, then the next form or the move.
  const leaving = useSave<{ save: boolean }, void>({ name: 'leave prompt', save: ({ save }) => answer(save) });
  const saving = leaving.pending;
  const error = leaving.failure ? errorText(leaving.failure, t) : '';
  // Kept by hand: a screen registers in an effect that runs again whenever this changes.
  const registerBeforeSignOut = useCallback((callback: () => Promise<DataError | null>) => {
    signOutChecks.current.push(callback);
    return () => {
      signOutChecks.current = signOutChecks.current.filter((item) => item !== callback);
    };
  }, []);
  // Kept by hand: a screen registers in an effect that runs again whenever this changes.
  const registerLeaveCheck = useCallback((check: ScreenLeaveCheck) => {
    leaveChecks.current.push(check);
    return () => {
      leaveChecks.current = leaveChecks.current.filter((item) => item !== check);
    };
  }, []);
  async function beforeSignOut() {
    if (guards.active()) return dataError('leave.signOutDraft');
    for (const check of signOutChecks.current.slice().reverse()) {
      const problem = await check();
      if (problem) return problem;
    }
    return null;
  }
  // A move that would ask while the prompt saves is dropped: the prompt goes on with the move it was asked for.
  function requestLeave(action: LeaveAction, within?: Element | null) {
    if (askedGuards(guards.list(), within).length && !applyingLeave.current) {
      if (saving) return;
      leaving.clear();
      setAnswered(noneAnswered);
      setPendingLeave({ action, within, saved: false });
    } else action(false);
  }
  // The browser's Back or Forward: a form with changes is asked about first, and the move waits
  // for the leave prompt; then the screens' checks, the last added first, and one may hold it.
  useLeaveCheck((go, to) => {
    const screensAllow = () =>
      leaveChecks.current
        .slice()
        .reverse()
        .every((check) => check(to, go));
    if (!guards.active()) return screensAllow();
    requestLeave(() => {
      if (screensAllow()) go();
    });
    return false;
  });
  useLayoutEffect(() => {
    if (previous.current === destination) return;
    previous.current = destination;
    const heading = [...document.querySelectorAll<HTMLElement>(`[data-workspace-screen="${destination}"] h1`)].find(
      isShown,
    );
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [destination]);
  // Save or Discard on the prompt, unless the form asked about cannot be answered yet.
  function leave({ save }: { save: boolean }) {
    const asked = nextGuard(askedGuards(guards.list(), pendingLeave?.within), answered);
    if (!pendingLeave || asked?.pending || (save && asked?.saveUnavailable)) return;
    void leaving.run({ save });
  }
  // Saves or discards the form asked about, then asks about the next one, or leaves when none is left.
  async function answer(save: boolean) {
    if (!pendingLeave) return;
    const asked = nextGuard(askedGuards(guards.list(), pendingLeave.within), answered);
    if (save && asked && !(await asked.save().catch(saveFailed))) throw dataError('leave.failed');
    if (!save) asked?.discard();
    const saved = pendingLeave.saved || (save && !!asked);
    const nowAnswered = asked ? new Set(answered).add(asked.key) : answered;
    if (nextGuard(askedGuards(guards.list(), pendingLeave.within), nowAnswered)) {
      setAnswered(nowAnswered);
      setPendingLeave({ ...pendingLeave, saved });
      return;
    }
    // The prompt is gone before the move, which may give the focus to the page under it.
    flushSync(() => setPendingLeave(undefined));
    apply(() => pendingLeave.action(saved));
  }
  // Runs the action the person asked for: a request it makes is not asked about again.
  function apply(action: () => void) {
    applyingLeave.current = true;
    try {
      action();
    } catch {
      applyingLeave.current = false;
      saveFailed();
    }
    applyingLeave.current = false;
  }
  function stay() {
    leaving.clear();
    setPendingLeave(undefined);
  }
  const navigation: Navigation = {
    destination,
    calendarAvailable,
    navigate: (next, leaveScreen) =>
      requestLeave(() => {
        leaveScreen?.();
        onNavigate?.(next);
      }),
    requestLeave,
    changedWithin: (within) => !!within && askedGuards(guards.list(), within).length > 0,
    register: guards.register,
    leavePromptOpen: !!pendingLeave,
    registerBeforeSignOut,
    beforeSignOut,
    registerLeaveCheck,
  };
  return (
    <WorkspaceNavigationContext value={navigation}>
      <WorkspaceHelp>{children}</WorkspaceHelp>
      {pendingLeave && (
        <Sheet title={t('leave.title')} dismissible={!saving} onClose={stay}>
          <div className="space-y-3">
            <p>{guard?.saveUnavailable ?? guard?.help ?? t('leave.help')}</p>
            {error && <StatusText alert>{error}</StatusText>}
            <Button
              disabled={saving || guard?.pending || !!guard?.saveUnavailable}
              onClick={() => leave({ save: true })}
            >
              {t('leave.save')}
            </Button>
            <Button variant="danger" disabled={saving || guard?.pending} onClick={() => leave({ save: false })}>
              {t('leave.discard')}
            </Button>
            <Button variant="secondary" disabled={saving} onClick={stay}>
              {t('leave.stay')}
            </Button>
          </div>
        </Sheet>
      )}
    </WorkspaceNavigationContext>
  );
}

const subscribeToNothing = () => () => {};

// A form's save that threw, or the move that followed, which the prompt words as a failed save.
function saveFailed(): never {
  throw dataError('leave.saveFailed');
}
