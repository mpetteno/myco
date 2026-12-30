import { useCareDue } from '@/features/calendar/hooks/useCareDue';
import type { CareGarden } from '@/features/calendar/types/careDue';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CareAdviceList } from './CareAdviceList';
import { CareDueSection } from './CareDueSection';
import { CareToComeList } from './CareToComeList';

type Props = {
  /** The garden as last recorded. */
  garden: CareGarden;
  /** Where the crops were planted. */
  bedId: string;
  areaId: string | undefined;
  /** Which of the crops that stand there they are (cropSelectionKey). */
  cropKeys: readonly string[];
};

/**
 * The care of crops that were planted, where their planting is shown: the care to do now and in
 * the next days, which can all be skipped at once, the care that comes later, and the advice
 * the crops follow. Nothing is drawn for crops that ask for none, or that no longer stand there.
 */
export function PlantedCare({ garden, bedId, areaId, cropKeys }: Props) {
  const { t } = useI18n();
  const care = useCareDue({ ...garden, place: { bedId, areaId, cropKeys } });
  return (
    <>
      <CareDueSection care={care} headingLevel={3} skipAll />
      <CareToComeList title={t('care.later')} rows={care.later} />
      <CareAdviceList rows={care.advice} folded />
    </>
  );
}
