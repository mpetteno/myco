import { useEffect, useRef, useState } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { focusIfShown, nothingFocused } from '@/shared/ui/focusIfShown';
import { StatusText } from '@/shared/ui/StatusText';

export function PhotoCamera({
  onPhoto,
  onClose,
  onChoose,
}: {
  onPhoto: (file: File) => void;
  onClose: () => void;
  onChoose?: () => void;
}) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const captureButton = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [capturing, setCapturing] = useState(false);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | undefined;
    const element = video.current;
    navigator.mediaDevices
      .getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } })
      .then((media) => {
        if (!active || !element) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = media;
        element.srcObject = media;
        return element.play();
      })
      .catch(() => {
        stream?.getTracks().forEach((track) => track.stop());
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (element) element.srcObject = null;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // The button that opened the camera is gone, and this one could not take the focus until now.
  useEffect(() => {
    if (ready && nothingFocused()) focusIfShown(captureButton.current);
  }, [ready]);

  function capture() {
    const frame = video.current;
    if (!frame?.videoWidth || !frame.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = frame.videoWidth;
    canvas.height = frame.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) {
      setFailed(true);
      return;
    }
    setCapturing(true);
    context.drawImage(frame, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!video.current) return;
        if (blob) onPhoto(new File([blob], 'camera-photo.jpg', { type: blob.type }));
        else {
          setCapturing(false);
          setFailed(true);
        }
      },
      'image/jpeg',
      0.9,
    );
  }

  return (
    <div className="space-y-3">
      <video
        ref={video}
        hidden={failed}
        muted
        playsInline
        onPlaying={() => setReady(true)}
        className="max-h-64 w-full rounded-lg bg-stone-950 object-contain"
      />
      {failed ? (
        <StatusText alert>{t('photo.cameraFailed')}</StatusText>
      ) : (
        !ready && <StatusText>{t('photo.cameraOpening')}</StatusText>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {!failed && (
          <Button ref={captureButton} type="button" onClick={capture} disabled={!ready || capturing}>
            {t('photo.capture')}
          </Button>
        )}
        {failed && onChoose && (
          <Button type="button" onClick={onChoose}>
            {t('photo.choose')}
          </Button>
        )}
        <Button type="button" variant="secondary" onClick={onClose} disabled={capturing}>
          {t('photo.closeCamera')}
        </Button>
      </div>
    </div>
  );
}
