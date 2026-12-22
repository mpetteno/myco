/*
 * The address of a photo to show: a file chosen now, or a saved photo downloaded by its path. The
 * address is let go when the photo changes or the screen closes. A photo never changes under its
 * path, so it is read here for each showing, not through a query whose policy would read it again
 * on a focus. See docs/architecture.md, "Loaded data".
 */

import { useEffect, useState } from 'react';

import { downloadPhoto } from './photoRepository';

/** The photo's address once it can be shown; `failed` once its download failed. */
export type PhotoUrl = { readonly url: string | undefined; readonly failed: boolean };

/** The address of `source`, a saved photo's path or a chosen file; nothing while there is none. */
export function usePhotoUrl(source: string | File | undefined): PhotoUrl {
  const [photo, setPhoto] = useState<{ source: string | File; url: string | null }>();
  useEffect(() => {
    if (!source) return;
    let active = true;
    let url: string | undefined;
    function show(blob: Blob) {
      if (!active || !source) return;
      url = URL.createObjectURL(blob);
      setPhoto({ source, url });
    }
    if (typeof source !== 'string') show(source);
    else
      void downloadPhoto(source).then(show, () => {
        if (active) setPhoto({ source, url: null });
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source]);
  const current = photo && photo.source === source ? photo : undefined;
  return { url: current?.url ?? undefined, failed: current?.url === null };
}
