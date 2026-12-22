import { useEffect, useRef, useState } from 'react';

import { PhotoPreview } from '@/shared/photos/PhotoPreview';
import { downloadPhoto } from '@/shared/photos/photoRepository';

export function NotePhoto({ path, lazy = false }: { path?: string | null; lazy?: boolean }) {
  const placeholder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(!lazy || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (!placeholder.current || near) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
      },
      { rootMargin: '200px' },
    );
    observer.observe(placeholder.current);
    return () => observer.disconnect();
  }, [near, path]);
  if (!path) return null;
  return near ? (
    <PhotoPreview path={path} download={downloadPhoto} />
  ) : (
    <div ref={placeholder} aria-hidden="true" className="h-16" />
  );
}
