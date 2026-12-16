/*
 * The workspace navigation every screen reads: where the user is, how to leave, and the leave guard
 * that asks to save, discard or stay when a form has changes. WorkspaceNavigation.tsx provides it.
 */

import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef } from 'react';
import type { FormEvent, RefObject } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';

import type { LeaveGuard } from './leaveGuards';

export type Destination = 'gardens' | 'catalogue' | 'calendar';

/** Where the person is among gardens, catalogue and calendar, and the guards asked before leaving. */
export type Navigation = {
  destination: Destination;
  calendarAvailable: boolean;
  navigate: (destination: Destination, leaveScreen?: () => void) => void;
  /**
   * Runs `action`, after the leave prompt when a form has changes. With `within`, only the
   * forms inside that element are asked: the ones of a sheet that is being closed.
   */
  request: (action: () => void, within?: Element | null) => void;
  /** Whether a form with changes is inside `within`. */
  changedWithin: (within: Element | null) => boolean;
  register: (guard: LeaveGuard) => () => void;
  suspended: boolean;
  registerBeforeSignOut: (callback: () => Promise<string | null>) => () => void;
  beforeSignOut: () => Promise<string | null>;
};

export const WorkspaceNavigationContext = createContext<Navigation | null>(null);

// What a form tells the leave guard, so that leaving with changes asks to save, discard or stay.
type FormLeave = {
  dirty: boolean;
  /** True while the form is saving. */
  pending?: boolean;
  submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean | void>;
  discard: () => void;
  /** Why the form cannot be saved now. The leave prompt shows it and turns Save off. */
  saveUnavailable?: string;
  /** Shown in the leave prompt in place of the general explanation. */
  help?: string;
};

export const useWorkspaceNavigation = (): Navigation | null => useContext(WorkspaceNavigationContext);

export function useWorkspaceBeforeSignOut(check: () => Promise<string | null>): void {
  const register = useWorkspaceNavigation()?.registerBeforeSignOut;
  const latest = useLatest(check);
  useLayoutEffect(() => register?.(() => latest.current()), [register, latest]);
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
  const navigation = useWorkspaceNavigation();
  const form = useRef<HTMLFormElement>(null);
  const key = useId();
  const latest = useLatest({ submit, discard, pending });
  const register = navigation?.register;
  useLayoutEffect(() => {
    if (!register || !dirty) return;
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
        return (await latest.current.submit({ preventDefault() {} } as FormEvent<HTMLFormElement>)) === true;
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
 * For a sheet: `close` closes it, after the leave prompt when a form inside `dialog` has changes,
 * and `guarded` says whether one has. Outside the workspace there is no prompt, and `close`
 * closes at once.
 */
export function useGuardedClose(
  dialog: RefObject<HTMLDialogElement | null>,
  onClose: () => void,
): { close: () => void; guarded: () => boolean } {
  const navigation = useWorkspaceNavigation();
  return {
    guarded: () => !!navigation?.changedWithin(dialog.current),
    close: () => (navigation ? navigation.request(onClose, dialog.current) : onClose()),
  };
}

export function useGuardedBack(onBack: () => void): () => void {
  const navigation = useWorkspaceNavigation();
  return () => (navigation ? navigation.request(onBack) : onBack());
}
