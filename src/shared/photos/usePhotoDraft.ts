import { useRef, useState } from 'react';

import { PHOTO_PREPARE_FAILED } from './photoStorage';
import { preparePhoto } from './preparePhoto';

export function usePhotoDraft() {
  const [value, setValue] = useState<File | null>();
  const [blocked, setBlocked] = useState(false);
  const prepared = useRef<{ id: string; file: File }>(undefined);

  function change(next?: File | null) {
    prepared.current = undefined;
    setValue(next);
  }

  async function resolve(upload: (id: string, file: File) => Promise<string>) {
    if (value == null) return value;
    if (!prepared.current) {
      try {
        prepared.current = { id: crypto.randomUUID(), file: await preparePhoto(value) };
      } catch {
        throw { code: PHOTO_PREPARE_FAILED };
      }
    }
    return upload(prepared.current.id, prepared.current.file);
  }

  return { value, blocked, setBlocked, dirty: value !== undefined, change, resolve };
}
