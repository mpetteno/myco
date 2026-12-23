import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { focusIfShown, nothingFocused } from '@/shared/ui/focusIfShown';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

import { PhotoCamera } from './PhotoCamera';
import { PhotoPreview } from './PhotoPreview';

// Any image the browser may decode is accepted; preparePhoto checks the shrunk file. Decoding a
// larger original can run a phone out of memory.
const MAX_ORIGINAL_BYTES = 50 * 1024 * 1024;

type Props = {
  path?: string | null;
  /** The photo of the form: undefined when untouched, null when removed. */
  value?: File | null;
  onChange: (value?: File | null) => void;
  /** Whether the photo keeps the form from being saved: a file was refused, or the camera is open. */
  onBlocked: (blocked: boolean) => void;
  /** What the photo is of. Without it, the photo is a note's. */
  name?: string;
  disabled?: boolean;
  readOnly?: boolean;
  cameraFallback?: boolean;
};

/** The photo of a form: the one it has, a file or the camera to choose another, and why a file was refused. */
export function PhotoField({ path, value, onChange, onBlocked, name, disabled, readOnly, cameraFallback }: Props) {
  const { t } = useI18n();
  const [refusal, setRefusal] = useState<TranslationKey | null>(null);
  // The photo before the last file chosen, to go back to when the browser cannot open that one.
  const [before, setBefore] = useState<File | null>();
  const [camera, setCamera] = useState(false);
  const libraryInput = useRef<HTMLInputElement>(null);
  const captureInput = useRef<HTMLInputElement>(null);
  const takeButton = useRef<HTMLButtonElement>(null);
  const chooseButton = useRef<HTMLButtonElement>(null);
  const help = useId();
  const savedPath = value === undefined ? path : null;
  const file = value ?? undefined;
  const hasPhoto = !!(file || savedPath);

  function refuse(reason: TranslationKey | null) {
    setRefusal(reason);
    onBlocked(reason !== null);
  }

  // The camera takes its buttons with it, so the focus goes back to the one that opened it.
  function closeCamera() {
    flushSync(() => setCamera(false));
    if (nothingFocused()) focusIfShown(takeButton.current);
  }

  function selectPhoto(next: File) {
    if (camera) closeCamera();
    const reason = refusalOf(next);
    refuse(reason);
    if (reason) return;
    setBefore(value);
    onChange(next);
  }

  function pick(input: HTMLInputElement) {
    const next = input.files?.[0];
    input.value = '';
    if (next) selectPhoto(next);
  }

  if (readOnly) return savedPath ? <PhotoPreview path={savedPath} name={name} /> : null;
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900">
      <legend className="px-1 text-sm font-medium">{t('photo.label')}</legend>
      <input
        ref={libraryInput}
        hidden
        aria-label={t('photo.choose')}
        type="file"
        accept="image/*"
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
          onPhoto={selectPhoto}
          onClose={() => {
            closeCamera();
            onBlocked(refusal !== null);
          }}
          onChoose={
            cameraFallback
              ? () => {
                  closeCamera();
                  onBlocked(refusal !== null);
                  libraryInput.current?.click();
                }
              : undefined
          }
        />
      ) : (
        <>
          <PhotoPreview
            path={savedPath}
            file={file}
            name={name}
            onError={
              file &&
              (() => {
                refuse('photo.unreadable');
                onChange(before);
              })
            }
          />
          <Hint size="sm" id={help}>
            {t('photo.help')}
          </Hint>
          <StatusText alert>{refusal ? t(refusal) : ''}</StatusText>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              ref={takeButton}
              type="button"
              variant="secondary"
              disabled={disabled}
              aria-describedby={help}
              onClick={() => {
                if (typeof navigator.mediaDevices?.getUserMedia === 'function') {
                  onBlocked(true);
                  setCamera(true);
                } else captureInput.current?.click();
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
          {refusal && (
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
                {t(hasPhoto ? 'photo.keepCurrent' : 'photo.continueWithout')}
              </Button>
            </div>
          )}
          {!refusal && hasPhoto && (
            <div className="sm:w-fit">
              <Button type="button" variant="secondary" disabled={disabled} onClick={() => onChange(null)}>
                {t('photo.remove')}
              </Button>
            </div>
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
