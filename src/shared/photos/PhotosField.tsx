import { useRef } from 'react';
import { flushSync } from 'react-dom';

import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { focusIfShown } from '@/shared/ui/focusIfShown';

import { photoName } from './photoName';
import { PhotoPicker } from './PhotoPicker';
import { PhotoPreview } from './PhotoPreview';
import { usePhotoPicking } from './usePhotoPicking';
import type { DraftPhoto, PhotosDraft } from './usePhotosDraft';

type Props = {
  draft: Pick<PhotosDraft, 'photos' | 'add' | 'remove' | 'reportBlocked'>;
  /** The most photos the form takes. */
  max: number;
  /** What the photos are of. */
  name: string;
  disabled: boolean;
};

/** The photos of a form that takes several: each with its own button to take it away, and room for others. */
export function PhotosField({ draft, max, name, disabled }: Props) {
  const { t } = useI18n();
  const picking = usePhotoPicking(draft.reportBlocked, usePhoneLayout());
  const field = useRef<HTMLDivElement>(null);
  const { photos } = draft;
  const room = max - photos.length;

  // The button goes with its photo, so the focus goes to the next one, or to the way to choose another.
  function remove(photo: DraftPhoto) {
    flushSync(() => draft.remove(photo.id));
    focusIfShown(field.current?.querySelector<HTMLButtonElement>('button') ?? null);
  }

  return (
    <div ref={field} className="min-w-0">
      <PhotoPicker
        picking={picking}
        room={room}
        goOnLabel="photo.goOn"
        disabled={disabled}
        onPick={(files) => {
          draft.add(files.slice(0, room));
          if (files.length > room) picking.refuse('photo.tooMany');
        }}
      >
        {photos.length > 0 && (
          <ul className="space-y-4">
            {photos.map((photo, index) => (
              <li key={photo.id} className="space-y-2">
                <PhotoPreview
                  path={photo.path}
                  file={photo.path === undefined ? photo.file : undefined}
                  name={photoName(name, index, photos.length)}
                  onError={
                    photo.path === undefined
                      ? () => {
                          draft.remove(photo.id);
                          picking.refuse('photo.unreadable');
                        }
                      : undefined
                  }
                />
                <div className="sm:w-fit">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={disabled}
                    aria-label={photos.length > 1 ? t('photo.removeNumber', { number: index + 1 }) : undefined}
                    onClick={() => remove(photo)}
                  >
                    {t('photo.remove')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PhotoPicker>
    </div>
  );
}
