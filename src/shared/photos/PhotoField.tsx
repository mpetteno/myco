import { useId, useRef, useState } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

import { PhotoCamera } from './PhotoCamera';
import { PhotoPreview } from './PhotoPreview';

// Any image the browser may decode is accepted; preparePhoto checks the shrunk file. Decoding a
// larger original can run a phone out of memory.
const MAX_ORIGINAL_BYTES = 50 * 1024 * 1024;

export function PhotoField({
  path,
  value,
  download,
  onChange,
  onBlocked,
  disabled,
  readOnly,
  cameraFallback,
}: {
  path?: string | null;
  value?: File | null;
  download: (path: string) => Promise<Blob>;
  onChange: (value: File | null) => void;
  onBlocked: (blocked: boolean) => void;
  disabled?: boolean;
  readOnly?: boolean;
  cameraFallback?: boolean;
}) {
  const { t } = useI18n();
  const [invalid, setInvalid] = useState(false);
  const [camera, setCamera] = useState(false);
  const libraryInput = useRef<HTMLInputElement>(null);
  const captureInput = useRef<HTMLInputElement>(null);
  const help = useId();
  const savedPath = value === undefined ? path : null;
  const file = value ?? undefined;

  function selectPhoto(next: File) {
    setCamera(false);
    const valid = next.type.startsWith('image/') && next.size > 0 && next.size <= MAX_ORIGINAL_BYTES;
    setInvalid(!valid);
    onBlocked(!valid);
    if (valid) onChange(next);
  }

  function pick(input: HTMLInputElement) {
    const next = input.files?.[0];
    input.value = '';
    if (next) selectPhoto(next);
  }

  if (readOnly) return savedPath ? <PhotoPreview path={savedPath} download={download} /> : null;
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900">
      <legend className="px-1 text-sm font-medium">{t('notes.image')}</legend>
      <input
        ref={libraryInput}
        hidden
        aria-label={t('notes.choosePhoto')}
        type="file"
        accept="image/*"
        disabled={disabled}
        onChange={(event) => pick(event.currentTarget)}
      />
      <input
        ref={captureInput}
        hidden
        aria-label={t('notes.takePhoto')}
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
            setCamera(false);
            onBlocked(invalid);
          }}
          onChoose={
            cameraFallback
              ? () => {
                  setCamera(false);
                  onBlocked(invalid);
                  libraryInput.current?.click();
                }
              : undefined
          }
        />
      ) : (
        <>
          <PhotoPreview path={savedPath} file={file} download={download} />
          {invalid ? (
            <StatusText alert id={help}>
              {t('notes.imageHelp')}
            </StatusText>
          ) : (
            <Hint size="sm" id={help}>
              {t('notes.imageHelp')}
            </Hint>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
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
              {t('notes.takePhoto')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={disabled}
              aria-describedby={help}
              onClick={() => libraryInput.current?.click()}
            >
              {t('notes.choosePhoto')}
            </Button>
          </div>
          {(file || savedPath || invalid) && (
            <div className="sm:w-fit">
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={() => {
                  if (invalid) {
                    setInvalid(false);
                    onBlocked(false);
                  } else onChange(null);
                }}
              >
                {t(invalid ? 'notes.clearInvalidImage' : 'notes.removeImage')}
              </Button>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
