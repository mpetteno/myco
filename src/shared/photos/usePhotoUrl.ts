/*
 * The address of a photo to show: a file chosen now, or a saved photo, downloaded the first time
 * it is shown and kept since (`queries.ts`). The address is let go when the photo changes or the
 * screen closes. See docs/architecture.md, "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';
import { useState, useSyncExternalStore } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';

import { photoQuery } from './queries';

/** The photo's address once it can be shown; `failed` once its download failed. */
export type PhotoUrl = { readonly url: string | undefined; readonly failed: boolean };

/** The address of `source`, a saved photo's path or a chosen file; nothing while there is none. */
export function usePhotoUrl(source: string | File | undefined): PhotoUrl {
  const download = useQuery(photoQuery(typeof source === 'string' && source ? source : undefined));
  const blob = typeof source === 'object' ? source : download.data;
  const [address, setAddress] = useState(() => addressOf(blob));
  if (useChanged([blob])) setAddress(addressOf(blob));
  return { url: useSyncExternalStore(address.hold, address.current), failed: !blob && download.isError };
}

// The address of `blob`: made when a screen starts to hold it, let go when the screen stops.
function addressOf(blob: Blob | undefined) {
  let url: string | undefined;
  return {
    hold: (changed: () => void) => {
      if (!blob) return () => {};
      const made = URL.createObjectURL(blob);
      url = made;
      changed();
      return () => {
        URL.revokeObjectURL(made);
        url = undefined;
      };
    },
    current: () => url,
  };
}
