import { sowingQuantity } from '@/domain/layout/areaPlan';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { SizeCm } from '@/domain/layout/garden';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { dividedList, mutedText } from '@/shared/ui/classNames';
import { formatArea } from '@/shared/units/area';
import { formatSize } from '@/shared/units/length';
import { formatGrams } from '@/shared/units/mass';

import { CropDot } from './CropDot';
import { RowAreaSummary } from './RowAreaSummary';

type Props = {
  plan: AreaPlan;
  bed: SizeCm;
  /** The plants of the plan; without it, while the plan has a mistake, no quantity is shown. */
  preview?: PlanPreview;
};

/** Every area of a bed under its number: what grows in it, how much of it, its size and its clearances. */
export function AreasSummary({ plan, bed, preview }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // Clearances are measured on the planned layout, laid out once for every area.
  const planned = previewPlan(plan, bed, { planned: true });
  // One crop is named with the format planted; a mixed area names the formats beside its counts.
  const title = (area: PlanArea) => {
    if (area.kind === 'broadcast') return display.sowing(area.sowing) || display.area(area, t);
    const single = area.kind === 'rows' && area.pattern.kind === 'single' ? area.pattern.crop : undefined;
    return single?.id && preview?.areas.get(area.id)?.points.length ? display.planting(single) : display.area(area, t);
  };
  return (
    <section aria-label={t('editor.areas')} className="space-y-2">
      <h3 className="font-semibold">{t('editor.areas')}</h3>
      <ul className={dividedList}>
        {plan.areas.map((area, index) => (
          <li key={area.id} className="space-y-0.5 py-2 first:pt-0 last:pb-0">
            <p className="flex items-start gap-2 font-medium">
              {area.kind === 'rows' && area.pattern.kind === 'single' && <CropDot crop={area.pattern.crop} />}
              <span className="min-w-0 break-words">
                {t('editor.areaNumber', { number: index + 1 })} · {title(area)}
              </span>
            </p>
            <p className={mutedText}>
              {formatSize(area, locale)} · {formatArea(area.widthCm * area.lengthCm, locale)}
              {area.purpose === 'green_manure' && ` · ${t('editor.greenManure')}`}
            </p>
            {area.kind === 'broadcast' && (
              <p>
                {t('editor.broadcast')}
                {preview &&
                  ` · ${area.density.toLocaleString(locale)} g/m² · ${t('editor.totalSeed')}: ${formatGrams(sowingQuantity(area).total, locale)}`}
              </p>
            )}
            {area.kind === 'rows' && preview && (
              <RowAreaSummary area={area} planned={planned} count={preview.areas.get(area.id)} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
