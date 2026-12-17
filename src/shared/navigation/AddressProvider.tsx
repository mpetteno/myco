import { createContext, useContext, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';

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
