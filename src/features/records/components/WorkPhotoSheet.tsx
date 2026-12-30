import type { FormEvent } from 'react';
import { createPortal } from 'react-dom';

import { MAX_WORK_PHOTOS } from '@/domain/calendar/workPhotos';
import type { PhotographedWork } from '@/domain/calendar/workPhotos';
import { useWorkPhotosForm } from '@/features/records/hooks/useWorkPhotos';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { PhotosField } from '@/shared/photos/PhotosField';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  gardenId: string;
  work: PhotographedWork;
  /** The title of the work. */
  name: string;
  /** The photos the work had when the sheet opened. */
  seen: readonly string[];
  onClose: () => void;
};

/** Adds photos to work already recorded, or takes them away. */
export function WorkPhotoSheet({ gardenId, work, name, seen, onClose }: Props) {
  const { t } = useI18n();
  const { draft, pending, failure, save } = useWorkPhotosForm(gardenId, work, seen);
  const form = useFormLeave({ dirty: draft.dirty || pending, pending, submit, discard: onClose });

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (draft.blocked || !(await save())) return false;
    onClose();
    return true;
  }

  // On the page itself: a draft's plan shows photos inside its own form, and a form may not stand in another.
  return createPortal(
    <Sheet title={t('photo.allOf', { name })} dismissible={!pending} onClose={onClose} full>
      <form ref={form} onSubmit={(event) => void submit(event)} className="space-y-4">
        <PhotosField draft={draft} max={MAX_WORK_PHOTOS} name={name} disabled={pending} />
        {failure && <ErrorText role="alert">{errorText(failure, t)}</ErrorText>}
        <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" disabled={draft.blocked || !draft.dirty} busy={pending} busyLabel={t('common.saving')}>
            {t('photo.save')}
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </Sheet>,
    document.body,
  );
}
