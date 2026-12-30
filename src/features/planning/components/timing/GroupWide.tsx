import type { ReactNode } from 'react';

import { useGroupWide } from '@/features/planning/hooks/useGroupWide';

/**
 * A month of the plan on a phone as wide as the group of its bed, so that its days can be pressed.
 * Under 360 px a month grid takes 12 px more on each side by itself (src/app/styles.css) and
 * scrolls sideways: the padding keeps it inside the group, which cuts what goes over its sides.
 */
export function GroupWide({ children }: { children: ReactNode }) {
  const { place, wide, framed } = useGroupWide();
  return (
    <div ref={place}>
      <div ref={wide} className={framed ? 'max-[360px]:px-3' : undefined}>
        {children}
      </div>
    </div>
  );
}
