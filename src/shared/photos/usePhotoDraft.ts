/*
 * The photo of a form until the form is saved. On save the caller passes its upload to
 * `resolve`, which prepares the file once and keeps the id it gave it, so a save that is tried
 * again uploads to the same path; a caller whose ids outlive the form names the id itself. A
 * photo the browser cannot prepare is the app's error, in its own words.
 */

import { useRef, useState } from 'react';

import { dataError } from '@/shared/errors/dataError';

import { preparePhoto } from './preparePhoto';

/** The photo of a form before it is saved: undefined when untouched, null when removed. */
export type PhotoDraft = {
  value: File | null | undefined;
  blocked: boolean;
  /** The field says whether it holds a photo that cannot be saved as it is. */
  reportBlocked: (blocked: boolean) => void;
  dirty: boolean;
  change: (next?: File | null) => void;
  /** Prepares the chosen photo once and uploads it as `id`, or the id it gave it; resolves to what `upload` returns. */
  resolve: (upload: (id: string, file: File) => Promise<string>, id?: string) => Promise<string | null | undefined>;
};

export function usePhotoDraft(): PhotoDraft {
  const [value, setValue] = useState<File | null>();
  const [blocked, setBlocked] = useState(false);
  const prepared = useRef<{ id: string; file: File }>(undefined);

  function change(next?: File | null) {
    prepared.current = undefined;
    setValue(next);
  }

  async function resolve(upload: (id: string, file: File) => Promise<string>, id?: string) {
    if (value == null) return value;
    if (!prepared.current) {
      try {
        prepared.current = { id: crypto.randomUUID(), file: await preparePhoto(value) };
      } catch {
        throw dataError('photo.preparationFailed');
      }
    }
    return upload(id ?? prepared.current.id, prepared.current.file);
  }

  return {
    value,
    blocked,
    reportBlocked: (next) => setBlocked(next),
    dirty: value !== undefined,
    change,
    resolve,
  };
}
