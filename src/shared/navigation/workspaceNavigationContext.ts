/*
 * The workspace navigation every screen reads: where the user is, how to leave, the leave guard
 * that asks to save, discard or stay when a form has changes, and the checks a screen adds for
 * the browser's Back or Forward. WorkspaceNavigationProvider.tsx provides it.
 */

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { FormEvent, RefObject } from 'react';

import type { DataError } from '@/shared/errors/dataError';
import { useLatest } from '@/shared/hooks/useLatest';

import type { Place } from './address';
import type { LeaveGuard } from './leaveGuards';
import { ScreenShownScope } from './ScreenShownScope';

/** The screens the menu goes to by an entry of its own, in the order it shows them. */
export const menuDestinations = ['gardens', 'catalogue'] as const;
export type MenuDestination = (typeof menuDestinations)[number];

export type Destination = MenuDestination | 'calendar';

/** What runs once a person may leave: `saved` when the leave prompt saved a form for it. */
export type LeaveAction = (saved: boolean) => void;

/** Where the person is among gardens, catalogue and calendar, and the guards asked before leaving. */
export type Navigation = {
  /** Null on the pages before the workspace (sign-in, the session check, the password change), which go nowhere. */
  destination: Destination | null;
  calendarAvailable: boolean;
  navigate: (destination: Destination, leaveScreen?: () => void) => void;
  /**
   * Runs `action`, after the leave prompt when a form has changes. With `within`, only the
   * forms inside that element are asked: the ones of a sheet that is being closed. The action may
   * run in a later render than the one it was asked in, and hears whether a form was saved first.
   */
  requestLeave: (action: LeaveAction, within?: Element | null) => void;
  /**
   * Runs `signOut`, after the leave prompt when a form has changes. The prompt then stays until
   * it has answered, with why it failed: Account may have closed with the form it was opened over.
   */
  requestSignOut: (signOut: () => Promise<DataError | undefined>) => void;
  /** Whether a form with changes is inside `within`. */
  changedWithin: (within: Element | null) => boolean;
  register: (guard: LeaveGuard) => () => void;
  leavePromptOpen: boolean;
  registerBeforeSignOut: (callback: () => Promise<DataError | null>) => () => void;
  beforeSignOut: () => Promise<DataError | null>;
  /** Adds a check for the browser's Back or Forward (see `useWorkspaceLeaveCheck`); returns the function that removes it. */
  registerLeaveCheck: (check: ScreenLeaveCheck) => () => void;
};

/**
 * What a screen asks before the browser's Back or Forward leaves the page, once the forms with
 * changes have been asked about: `to` is where the move goes. True lets the move happen. To hold
 * it, the check returns false and keeps `go`, which makes the move when called later.
 */
export type ScreenLeaveCheck = (to: Place, go: () => void) => boolean;

export const WorkspaceNavigationContext = createContext<Navigation | null>(null);

/** What a form tells the leave guard, so that leaving with changes asks to save, discard or stay. */
export type FormLeave = {
  dirty: boolean;
  /** True while the form is saving. */
  pending?: boolean;
  /** Saves the form: from its own submit, with the event, or from the leave prompt, without one. */
  submit: (event?: FormEvent<HTMLFormElement>) => Promise<boolean | void>;
  discard: () => void;
  /** Why the form cannot be saved now. The leave prompt shows it and turns Save off. */
  saveUnavailable?: string;
  /** Shown in the leave prompt in place of the general explanation. */
  help?: string;
};

/** The navigation of the workspace, or of the pages before it. A screen with neither above it fails at once. */
export function useWorkspaceNavigation(): Navigation {
  const navigation = useContext(WorkspaceNavigationContext);
  if (!navigation) throw new Error('A screen is drawn outside WorkspaceNavigationProvider');
  return navigation;
}

export function useWorkspaceBeforeSignOut(check: () => Promise<DataError | null>): void {
  const register = useWorkspaceNavigation().registerBeforeSignOut;
  const latest = useLatest(check);
  useLayoutEffect(() => register(() => latest.current()), [register, latest]);
}

/**
 * Adds `check` to what the browser's Back or Forward asks while the screen is shown. A screen kept
 * mounted behind another asks nothing, as what it would ask could not show: `behind`, when given,
 * is asked in its place then, and may hold the move.
 */
export function useWorkspaceLeaveCheck(check: ScreenLeaveCheck, behind?: ScreenLeaveCheck): void {
  const register = useWorkspaceNavigation().registerLeaveCheck;
  const shown = useContext(ScreenShownScope);
  const latest = useLatest({ check, behind });
  const asksBehind = behind !== undefined;
  useLayoutEffect(() => {
    if (shown) return register((to, go) => latest.current.check(to, go));
    return asksBehind ? register((to, go) => latest.current.behind?.(to, go) ?? true) : undefined;
  }, [register, latest, shown, asksBehind]);
}

/** Registers the form's own save, so that leaving shares its validation and its error handling. */
export function useFormLeave({
  dirty,
  pending = false,
  submit,
  discard,
  saveUnavailable,
  help,
}: FormLeave): RefObject<HTMLFormElement | null> {
  const { register } = useWorkspaceNavigation();
  const form = useRef<HTMLFormElement>(null);
  const key = useId();
  const latest = useLatest({ submit, discard, pending });
  useLayoutEffect(() => {
    if (!dirty) return;
    return register({
      key,
      pending,
      element: () => form.current,
      saveUnavailable,
      help,
      discard: () => latest.current.discard(),
      save: async () => {
        // A form that sets noValidate checks its fields in its own submit; any other is checked by the browser.
        const element = form.current;
        if (latest.current.pending || (element && !element.noValidate && !element.reportValidity())) return false;
        return (await latest.current.submit()) === true;
      },
    });
  }, [register, key, latest, dirty, pending, saveUnavailable, help]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return form;
}

/**
 * For a sheet, or a form's own Close inside one: `close` closes it, after the leave prompt when a
 * form inside `within` has changes, and `guarded` says whether one has.
 */
export function useGuardedClose(
  within: RefObject<Element | null>,
  onClose: () => void,
): { close: () => void; guarded: () => boolean } {
  const navigation = useWorkspaceNavigation();
  return {
    guarded: () => navigation.changedWithin(within.current),
    close: () => navigation.requestLeave(() => onClose(), within.current),
  };
}

/**
 * For a screen with panels that hold a form: `leaveForms` runs what closes a panel or puts another in
 * its place, after the leave prompt when a form inside `forms` has changes.
 */
export function useFormsLeave<T extends HTMLElement>(): {
  forms: RefObject<T | null>;
  leaveForms: (action: LeaveAction) => void;
} {
  const navigation = useWorkspaceNavigation();
  const forms = useRef<T>(null);
  return { forms, leaveForms: (action) => navigation.requestLeave(action, forms.current) };
}

export function useGuardedBack(onBack: () => void): () => void {
  const navigation = useWorkspaceNavigation();
  return () => navigation.requestLeave(() => onBack());
}
