import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { careAfterPlanting } from '@/domain/calendar/careAfterPlanting';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { CareAdviceList } from '@/features/calendar/components/CareAdviceList';
import { CareToComeList } from '@/features/calendar/components/CareToComeList';
import { PlantedCare } from '@/features/calendar/components/PlantedCare';
import { useCareGarden } from '@/features/calendar/hooks/useCareGarden';
import { usePlannerView } from '@/features/planning/hooks/plannerContext';
import { plantingCrops } from '@/features/planning/utils/plantedPlace';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

type Props = {
  /** The planting, sowing or transplant the card is of. */
  activity: ActivityProposal;
  /** Of the crops it puts in the ground, the one the card is of; all of them when absent. */
  cropKey?: string;
  /** The day it is planned for, while it has one and is not done. */
  day?: string;
  /** It is done: its crops stand in the garden as last recorded. */
  planted: boolean;
};

/**
 * The care of what a card of the plan plants. Until the planting is done, with a day: the care
 * its crops will ask for, each on the day it comes if they are planted that day, to read. Once it
 * is done: the care to do for them where they stand, as today's work lists it. None of it is work
 * of the draft, which closes without it. See docs/activities.md, "Care after planting".
 */
export function PlantingCare({ activity, cropKey, day, planted }: Props) {
  const { t, locale } = useI18n();
  const { garden, reference } = usePlannerView();
  const care = useCareGarden(garden);
  const { bedId, areaId } = activity;
  const crops = plantingCrops(activity, garden, cropKey);
  if (!bedId || !crops.length) return null;
  if (planted)
    return care ? (
      <PlantedCare garden={care} bedId={bedId} areaId={areaId} cropKeys={crops.map(cropSelectionKey)} />
    ) : null;
  if (!day) return null;
  const { toCome, advice } = careAfterPlanting(crops, day, reference.references);
  return (
    <>
      <CareToComeList
        title={t('care.afterPlanting')}
        hint={t('care.afterPlantingHint', { date: formatDay(day, locale) })}
        rows={toCome}
        showCrops={crops.length > 1}
      />
      <CareAdviceList rows={advice} folded />
    </>
  );
}
