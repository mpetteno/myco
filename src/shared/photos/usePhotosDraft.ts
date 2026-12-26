/*
 * The photos of a form that takes several, until the form is saved: those it had, less those taken
 * away, then the new ones. On save the caller passes its upload to `resolve`, which prepares each
 * file once and keeps its id, so a save that is tried again uploads to the same paths.
 */

import { useRef, useState } from 'react';

import { preparedPhoto } from './preparedPhoto';

/** A photo of the form: one already saved, by its path, or a file chosen now. */
export type DraftPhoto =
  | { readonly id: string; readonly path: string }
  | { readonly id: string; readonly path?: undefined; readonly file: File };

export type PhotosDraft = {
  readonly photos: readonly DraftPhoto[];
  readonly blocked: boolean;
  /** The field says whether it holds something that cannot be saved as it is. */
  readonly reportBlocked: (blocked: boolean) => void;
  readonly dirty: boolean;
  readonly add: (files: readonly File[]) => void;
  readonly remove: (id: string) => void;
  /** Uploads the new photos and answers the paths of all, in order. */
  readonly resolve: (upload: (id: string, file: File) => Promise<string>) => Promise<string[]>;
};

/** `saved` are the paths of the photos the form opens with. */
export function usePhotosDraft(saved: readonly string[]): PhotosDraft {
  const [photos, setPhotos] = useState<readonly DraftPhoto[]>(() => saved.map((path) => ({ id: path, path })));
  const [blocked, setBlocked] = useState(false);
  const prepared = useRef(new Map<string, File>());

  async function resolve(upload: (id: string, file: File) => Promise<string>) {
    const paths: string[] = [];
    // One at a time: a phone holds one large photo at once.
    for (const photo of photos) {
      if (photo.path !== undefined) {
        paths.push(photo.path);
        continue;
      }
      const file = prepared.current.get(photo.id) ?? (await preparedPhoto(photo.file));
      prepared.current.set(photo.id, file);
      paths.push(await upload(photo.id, file));
    }
    return paths;
  }

  return {
    photos,
    blocked,
    reportBlocked: (next) => setBlocked(next),
    dirty: photos.length !== saved.length || photos.some(({ path }) => path === undefined),
    add: (files) => setPhotos((current) => [...current, ...files.map((file) => ({ id: crypto.randomUUID(), file }))]),
    remove: (id) => setPhotos((current) => current.filter((photo) => photo.id !== id)),
    resolve,
  };
}
