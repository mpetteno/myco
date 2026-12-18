import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

import { useLatest } from '@/shared/hooks/useLatest';

import type { Place } from './address';
import { createAddressStore } from './addressStore';
import type { AddressStore } from './addressStore';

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
 * Asks `mayLeave` before a Back or Forward of the browser leaves the entry shown, with the
 * place it goes to: see `guardLeave` in addressStore.ts. Without an AddressProvider nothing is asked.
 */
export function useLeaveCheck(mayLeave: (go: () => void, to: Place) => boolean): void {
  const store = useContext(AddressContext);
  const latest = useLatest(mayLeave);
  useEffect(() => store?.guardLeave((go, to) => latest.current(go, to)), [store, latest]);
}

/**
 * While `open`, the browser's Back closes what is shown over the page instead of leaving it:
 * `onBack` answers true when it closed, false to stay. See `addOverlay` in addressStore.ts.
 * Without an AddressProvider Back is left alone.
 */
export function useOverlayEntry(open: boolean, onBack: () => boolean): void {
  const store = useContext(AddressContext);
  const latest = useLatest(onBack);
  useEffect(() => {
    if (!open || !store) return;
    let remove: (() => void) | undefined;
    // The entry is added once React has finished mounting, the second run of StrictMode included.
    const timer = window.setTimeout(() => {
      remove = store.addOverlay(() => latest.current());
    }, 0);
    return () => {
      window.clearTimeout(timer);
      remove?.();
    };
  }, [open, store, latest]);
}
