import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';

import type { Place } from './address';
import { createAddressStore } from './addressStore';
import type { AddressStore } from './addressStore';
import { BackStepsScope } from './BackStepsScope';
import type { PageBackAction } from './pageBackContext';

/** Where the person is, and the ways to go elsewhere. */
export type Address = Pick<AddressStore, 'navigate' | 'back'> & {
  readonly place: Place;
  /** The place Back returns to, when the app added the entry now shown. */
  readonly previous: Place | undefined;
};

const AddressContext = createContext<AddressStore | null>(null);

/** Gives the screens under it the app's one address store (addressStore.ts). */
export function AddressProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createAddressStore);
  return <AddressContext value={store}>{children}</AddressContext>;
}

/** The place the browser's address names now, and the ways to go to another. */
export function useAddress(): Address {
  const store = useContext(AddressContext);
  if (!store) throw new Error('The address is read under an AddressProvider');
  const place = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const previous = useSyncExternalStore(store.subscribe, store.getPrevious);
  return { place, previous, navigate: store.navigate, back: store.back };
}

/**
 * Calls `onChange` with the place the address names whenever it may have changed, at once and
 * not after the screens show it: a move the leave check holds and undoes is no change. Without
 * an AddressProvider nothing is called.
 */
export function useAddressChange(onChange: (place: Place) => void): void {
  const store = useContext(AddressContext);
  const latest = useLatest(onChange);
  useEffect(() => store?.subscribe(() => latest.current(store.getSnapshot())), [store, latest]);
}

/**
 * Asks `mayLeave` before a Back or Forward of the browser leaves the entry shown, with the
 * place it goes to: see `guardLeave` in addressStore.ts. Without an AddressProvider nothing is asked.
 */
export function useLeaveCheck(mayLeave: (go: () => void, to: Place) => boolean): void {
  const store = useContext(AddressContext);
  const latest = useLatest(mayLeave);
  useEffect(() => store?.guardLeave((go, to) => latest.current(go, to)), [store, latest]);
}

/**
 * On a phone, while there is an `arrow`, the browser's Back does what that arrow does, if its step
 * is the one on top: see backSteps.ts for the levels. A disabled arrow keeps the person where they
 * are. Nothing on a computer, on a screen kept mounted behind another, or without an AddressProvider.
 */
export function useBackStep(level: number, arrow: Pick<PageBackAction, 'onClick' | 'disabled'> | undefined): void {
  const store = useContext(AddressContext);
  const shown = useContext(BackStepsScope);
  const phoneLayout = usePhoneLayout();
  const latest = useLatest(arrow);
  const open = !!arrow && shown && phoneLayout;
  useEffect(() => {
    if (!open) return;
    return store?.addStep({
      level,
      onBack: () => {
        if (!latest.current?.disabled) latest.current?.onClick();
      },
    });
  }, [open, store, latest, level]);
}
