import { useEffect, useRef, useState } from 'react';

import { PhotoPreview } from './PhotoPreview';

type Props = {
  path?: string | null;
  /** What the photo is of. Without it, the photo is a note's. */
  name?: string;
  /** Whether the photo waits until it is near the screen; false shows it at once. */
  lazy?: boolean;
};

/** A saved photo in a list, downloaded when the person is about to see it. */
export function LazyPhoto({ path, name, lazy = true }: Props) {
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
    <PhotoPreview path={path} name={name} />
  ) : (
    <div ref={placeholder} aria-hidden="true" className="h-16" />
  );
}
