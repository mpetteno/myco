import { useCareDue } from '@/features/calendar/hooks/useCareDue';
import type { CareGarden } from '@/features/calendar/types/careDue';

import { CareDueSection } from './CareDueSection';

type Props = {
  /** The garden, or the one place of it, whose care is listed. */
  garden: CareGarden;
  /** The level of its heading in the page it is in. */
  headingLevel: 2 | 3;
};

/** «Care to do» where a screen only places it: the list reads what it needs itself. */
export function CareDueList({ garden, headingLevel }: Props) {
  const care = useCareDue(garden);
  return <CareDueSection care={care} headingLevel={headingLevel} />;
}
