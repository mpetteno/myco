import { isLivingMulch } from '@/domain/catalogue/mulchCatalogue';
import { areaNumberList } from '@/domain/layout/areaOrder';
import type { GardenTotals } from '@/domain/layout/gardenTotals';
import { totalMulchEstimates } from '@/domain/layout/mulchEstimate';
import { bedsByMulch } from '@/domain/layout/mulchPlan';
import type { MulchedBeds } from '@/domain/layout/mulchPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useMaterialLooks } from '@/features/catalogue/mulch-materials/hooks/useMaterialLooks';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { dividedList, mutedText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

import { MulchTotalAmount } from './MulchTotalAmount';

type Props = {
  beds: GardenTotals['plannedBeds'];
  /** How many beds the garden has, mulched or not. */
  bedCount: number;
};

/** What a garden is mulched with, by type: how much of it, and the beds that have it. */
export function GardenMulchSummary({ beds, bedCount }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const areas = beds.flatMap((bed) => bed.areas);
  const looks = useMaterialLooks({ enabled: areas.some(({ mulch }) => mulch.length > 0) });
  const totals = totalMulchEstimates(areas, looks);
  const types = bedsByMulch(beds)
    .map((type) => ({
      ...type,
      name: display.material(type.material),
      amounts: totals.filter(({ material }) => material.id === type.material.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  if (!types.length) return null;
  const living = types.filter(({ material }) => isLivingMulch(material));
  const laid = types.filter(({ material }) => !isLivingMulch(material));
  const everywhere = ({ wholeBeds }: MulchedBeds) => bedCount > 1 && wholeBeds.length === bedCount;
  return (
    <section aria-label={t('mulch.title')} className="space-y-2">
      <h3 className="font-semibold">{t('mulch.title')}</h3>
      <ul className={dividedList}>
        {laid.map(({ name, amounts, ...type }) => (
          <li key={type.material.id} className="space-y-0.5 py-2 first:pt-0 last:pb-0">
            <div className="flex flex-wrap justify-between gap-x-3">
              <span className="min-w-0 font-medium break-words">{name}</span>
              <span className="tabular-nums">
                {amounts.map((total) => (
                  <span key={total.key} className="block">
                    <MulchTotalAmount total={total} />
                  </span>
                ))}
              </span>
            </div>
            <MulchPlaces type={type} everywhere={everywhere(type)} />
          </li>
        ))}
        {living.length > 0 && (
          <li className="space-y-1 py-2 first:pt-0 last:pb-0">
            <p className="font-medium">{t('harvest.livingMulch')}</p>
            <ul className="space-y-1">
              {living.map(({ name, ...type }) => (
                <li key={type.material.id} className="flex flex-wrap justify-between gap-x-3">
                  <span className="min-w-0 break-words">{name}</span>
                  <MulchPlaces type={type} everywhere={everywhere(type)} />
                </li>
              ))}
            </ul>
          </li>
        )}
      </ul>
      {totals.length > 0 && <Hint>{t('mulch.basis')}</Hint>}
    </section>
  );
}

// The beds mulched all over by name, then each other bed with the numbers of its areas.
function MulchPlaces({ type, everywhere }: { type: MulchedBeds; everywhere: boolean }) {
  const { t, locale } = useI18n();
  const { wholeBeds, partlyIn } = type;
  return (
    <div className={mutedText}>
      {wholeBeds.length > 0 && (
        <p className="break-words">
          {everywhere
            ? t('mulch.everyBed')
            : formatList(
                wholeBeds.map(({ name }) => name),
                locale,
              )}
        </p>
      )}
      {partlyIn.map(({ id, name, numbers }) => (
        <p key={id} className="break-words">
          {name}: {t('mulch.areaNumbers', { count: numbers.length, numbers: areaNumberList(numbers, locale) })}
        </p>
      ))}
    </div>
  );
}
