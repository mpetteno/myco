import { depthReasons } from '@/domain/advice/suggestionReasons';
import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { GuidanceList } from '@/features/catalogue/components/GuidanceList';
import { hasGuidance, plantingGuidance } from '@/features/catalogue/utils/guidanceFields';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { AdviceReasons } from './AdviceReasons';

/** What planting a crop takes: how deep, how long in the seedbed, its turns and its base dressing. */
export function PlantingFacts({ crop, references }: { crop: CropSnapshot; references: ReferenceTablesWithCrops }) {
  const { t } = useI18n();
  const guidance = effectiveGuidance(references, crop.id, crop.cultivarId);
  const depths = depthReasons(references, crop);
  if (!depths.length && !hasGuidance(guidance, plantingGuidance)) return null;
  return (
    <section aria-label={t('suggestions.beforePlanting')} className="space-y-1.5">
      <h6 className="font-semibold">{t('suggestions.beforePlanting')}</h6>
      <GuidanceList crop={crop} guidance={guidance} keys={plantingGuidance} />
      <AdviceReasons items={depths} />
    </section>
  );
}
