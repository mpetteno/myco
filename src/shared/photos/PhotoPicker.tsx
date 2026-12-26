import { useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { flushSync } from 'react-dom';

import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { focusIfShown, nothingFocused } from '@/shared/ui/focusIfShown';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

import { PhotoCamera } from './PhotoCamera';
import type { PhotoPicking } from './usePhotoPicking';

// Any image the browser may decode is accepted; preparePhoto checks the shrunk file. Decoding a
// larger original can run a phone out of memory.
const MAX_ORIGINAL_BYTES = 50 * 1024 * 1024;

type Props = {
  picking: PhotoPicking;
  /** How many photos the field may still take; without it, a new photo takes the place of the one there. */
  room?: number;
  /** The button that goes on after a refused file. */
  goOnLabel: TranslationKey;
  /** The files chosen that can be photos, as far as their kind and size tell. */
  onPick: (files: readonly File[]) => void;
  disabled?: boolean;
  /** The photos the field has, above the ways to choose one. */
  children: ReactNode;
  /** What comes under them while no file was refused. */
  footer?: ReactNode;
};

/** The frame of a photo field: a file or the camera to choose a photo, and why a file was refused. */
export function PhotoPicker({ picking, room, goOnLabel, onPick, disabled, children, footer }: Props) {
  const { t } = useI18n();
  const { refusal, refuse, camera, showCamera, cameraFallback } = picking;
  const libraryInput = useRef<HTMLInputElement>(null);
  const captureInput = useRef<HTMLInputElement>(null);
  const takeButton = useRef<HTMLButtonElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const help = useId();
  const several = room !== undefined;

  // The camera takes its buttons with it, so the focus goes back to the one that opened it.
  function closeCamera() {
    flushSync(() => showCamera(false));
    if (nothingFocused()) focusIfShown(takeButton.current);
  }

  function select(files: readonly File[]) {
    if (!files.length) return;
    if (camera) closeCamera();
    const accepted = files.filter((file) => !refusalOf(file));
    refuse(files.map(refusalOf).find((reason) => reason !== null) ?? null);
    if (accepted.length) onPick(accepted);
  }

  function pick(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = '';
    select(files);
  }

  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900">
      <legend className="px-1 text-sm font-medium">{t(several ? 'photo.labelSeveral' : 'photo.label')}</legend>
      <input
        ref={libraryInput}
        hidden
        aria-label={t('photo.choose')}
        type="file"
        accept="image/*"
        multiple={several}
        disabled={disabled}
        onChange={(event) => pick(event.currentTarget)}
      />
      <input
        ref={captureInput}
        hidden
        aria-label={t('photo.take')}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={disabled}
        onChange={(event) => pick(event.currentTarget)}
      />
      {camera ? (
        <PhotoCamera
          onPhoto={(file) => select([file])}
          onClose={closeCamera}
          onChoose={
            cameraFallback
              ? () => {
                  closeCamera();
                  libraryInput.current?.click();
                }
              : undefined
          }
        />
      ) : (
        <>
          {children}
          <Hint size="sm" id={help}>
            {t(several ? 'photo.helpSeveral' : 'photo.help')}
          </Hint>
          <StatusText alert>{refusal ? t(refusal) : ''}</StatusText>
          {room !== 0 && (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                ref={takeButton}
                type="button"
                variant="secondary"
                disabled={disabled}
                aria-describedby={help}
                onClick={() => {
                  if (typeof navigator.mediaDevices?.getUserMedia === 'function') showCamera(true);
                  else captureInput.current?.click();
                }}
              >
                {t('photo.take')}
              </Button>
              <Button
                ref={chooseButton}
                type="button"
                variant="secondary"
                disabled={disabled}
                aria-describedby={help}
                onClick={() => libraryInput.current?.click()}
              >
                {t(refusal ? 'photo.chooseAnother' : 'photo.choose')}
              </Button>
            </div>
          )}
          {refusal ? (
            <div className="sm:w-fit">
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={() => {
                  refuse(null);
                  // This button goes with the refusal.
                  chooseButton.current?.focus();
                }}
              >
                {t(goOnLabel)}
              </Button>
            </div>
          ) : (
            footer
          )}
        </>
      )}
    </fieldset>
  );
}

// Why a file cannot be the photo, as far as its kind and size tell; whether it opens shows when it is drawn.
function refusalOf(file: File): TranslationKey | null {
  // Some systems do not name the kind of a photo, such as a HEIC one: drawing it tells.
  if ((file.type && !file.type.startsWith('image/')) || file.size === 0) return 'photo.notPhoto';
  return file.size > MAX_ORIGINAL_BYTES ? 'photo.tooLarge' : null;
}
