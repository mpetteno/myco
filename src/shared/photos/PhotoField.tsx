import { useState } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PhotoPicker } from './PhotoPicker';
import { PhotoPreview } from './PhotoPreview';
import { usePhotoPicking } from './usePhotoPicking';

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
  cameraFallback?: boolean;
};

/** The photo of a form: the one it has, a file or the camera to choose another, and why a file was refused. */
export function PhotoField({ path, value, onChange, onBlocked, name, disabled, cameraFallback }: Props) {
  const { t } = useI18n();
  const picking = usePhotoPicking(onBlocked, cameraFallback);
  // The photo before the last file chosen, to go back to when the browser cannot open that one.
  const [before, setBefore] = useState<File | null>();
  const savedPath = value === undefined ? path : null;
  const file = value ?? undefined;
  const hasPhoto = !!(file || savedPath);
  return (
    <PhotoPicker
      picking={picking}
      goOnLabel={hasPhoto ? 'photo.keepCurrent' : 'photo.continueWithout'}
      disabled={disabled}
      onPick={([next]) => {
        setBefore(value);
        onChange(next);
      }}
      footer={
        hasPhoto && (
          <div className="sm:w-fit">
            <Button type="button" variant="secondary" disabled={disabled} onClick={() => onChange(null)}>
              {t('photo.remove')}
            </Button>
          </div>
        )
      }
    >
      <PhotoPreview
        path={savedPath}
        file={file}
        name={name}
        onError={
          file &&
          (() => {
            picking.refuse('photo.unreadable');
            onChange(before);
          })
        }
      />
    </PhotoPicker>
  );
}
