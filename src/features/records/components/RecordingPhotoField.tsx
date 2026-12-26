import type { RecordingPhoto } from '@/features/records/hooks/useRecordingPhoto';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { PhotoField } from '@/shared/photos/PhotoField';

type Props = {
  photo: RecordingPhoto;
  /** The title of the work, which names its photo. */
  name: string;
  disabled: boolean;
};

/** The photo of work as it is recorded. */
export function RecordingPhotoField({ photo, name, disabled }: Props) {
  const cameraFallback = usePhoneLayout();
  return (
    <PhotoField
      value={photo.value}
      name={name}
      onChange={photo.change}
      onBlocked={photo.reportBlocked}
      disabled={disabled}
      cameraFallback={cameraFallback}
    />
  );
}
