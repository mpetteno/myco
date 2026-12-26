/*
 * What a photo field is doing while a photo is chosen: whether its camera is open, and why the
 * last file was refused. Either keeps the form from being saved until the person decides.
 */

import { useState } from 'react';

import type { TranslationKey } from '@/shared/i18n/i18n';

/** The camera and the refusal of a photo field, for its PhotoPicker. */
export type PhotoPicking = {
  readonly refusal: TranslationKey | null;
  /** Says why a file was refused, or with null that the person goes on. */
  readonly refuse: (reason: TranslationKey | null) => void;
  readonly camera: boolean;
  readonly showCamera: (open: boolean) => void;
  /** Whether a camera that fails offers the photos of the device instead. */
  readonly cameraFallback: boolean;
};

export function usePhotoPicking(onBlocked: (blocked: boolean) => void, cameraFallback = false): PhotoPicking {
  const [refusal, setRefusal] = useState<TranslationKey | null>(null);
  const [camera, setCamera] = useState(false);
  return {
    refusal,
    refuse: (reason) => {
      setRefusal(reason);
      onBlocked(reason !== null);
    },
    camera,
    showCamera: (open) => {
      setCamera(open);
      onBlocked(open || refusal !== null);
    },
    cameraFallback,
  };
}
