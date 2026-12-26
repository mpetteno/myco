import type { FormEvent } from 'react';

import type { PhotographedWork } from '@/domain/calendar/workPhotos';
import { useWorkPhotoForm } from '@/features/records/hooks/useWorkPhoto';
import { errorText } from '@/shared/errors/dataError';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { PhotoField } from '@/shared/photos/PhotoField';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  gardenId: string;
  work: PhotographedWork;
  /** The title of the work. */
  name: string;
  /** The photo the work had when the sheet opened. */
  seen: string | undefined;
  onClose: () => void;
};

/** Adds, changes or takes away the photo of work already recorded. */
export function WorkPhotoSheet({ gardenId, work, name, seen, onClose }: Props) {
  const { t } = useI18n();
  const cameraFallback = usePhoneLayout();
  const { photo, pending, failure, save } = useWorkPhotoForm(gardenId, work, seen);
  const form = useFormLeave({ dirty: photo.dirty || pending, pending, submit, discard: onClose });

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (photo.blocked || !(await save())) return false;
    onClose();
    return true;
  }

  return (
    <Sheet title={t('photo.of', { name })} dismissible={!pending} onClose={onClose}>
      <form ref={form} onSubmit={(event) => void submit(event)} className="space-y-4">
        <PhotoField
          path={seen}
          value={photo.value}
          name={name}
          onChange={photo.change}
          onBlocked={photo.reportBlocked}
          disabled={pending}
          cameraFallback={cameraFallback}
        />
        {failure && <ErrorText role="alert">{errorText(failure, t)}</ErrorText>}
        <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" disabled={photo.blocked || !photo.dirty} busy={pending} busyLabel={t('common.saving')}>
            {t('photo.save')}
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
