import type { ReactNode } from 'react';

import { MonthGridContext } from '@/features/calendar/hooks/monthGridContext';
import type { MonthGridDisplay } from '@/features/calendar/hooks/monthGridContext';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  month: string;
  /** Days before it cannot be chosen, nor months before its month. */
  minDay?: string;
  disabled?: boolean;
  /** Shorter days and a short month name, for a grid in a panel or a card. */
  compact?: boolean;
  /** The grid is in a section with a title of its own: the month's name is a heading one level lower. */
  inSection?: boolean;
  /** A header (`MonthSteps` or `RecordSteps`), the days (`MonthDays`), then the legend the screen wants. */
  children: ReactNode;
};

/** The frame of a month grid. The parts inside it read the month and how the grid behaves from it. */
export function MonthGrid({ month, minDay, disabled = false, compact = false, inSection = false, children }: Props) {
  const { t } = useI18n();
  const grid: MonthGridDisplay = { month, minDay, disabled, compact, inSection };
  return (
    <section
      aria-label={t('calendar.month')}
      className="phone-month-grid space-y-2 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-900"
    >
      <MonthGridContext value={grid}>{children}</MonthGridContext>
    </section>
  );
}
