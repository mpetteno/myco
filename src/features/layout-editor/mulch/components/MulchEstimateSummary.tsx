import type { PlanArea } from '@/domain/layout/areaPlan';
import { formatMulchEstimate, totalMulchEstimates } from '@/domain/layout/mulchEstimate';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText, summaryBox } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { formatArea } from '@/shared/units/area';

import { MulchLayerAmount } from './MulchLayerAmount';

export function MulchEstimateSummary({
  areas,
  showLayers = false,
}: {
  areas: readonly PlanArea[];
  showLayers?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const totals = totalMulchEstimates(areas)
    .map((total) => ({ ...total, name: display.material(total.material) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale) || a.unit.localeCompare(b.unit));
  if (!totals.length && !(showLayers && areas.length)) return null;
  return (
    <section aria-label={t('mulch.quantities')} className="space-y-2">
      <h3 className="font-semibold">{t('mulch.quantities')}</h3>
      {totals.length > 0 && (
        <>
          <dl className={summaryBox}>
            {totals.map((total) => {
              const { key, name, layersWithoutDepth, layersWithoutWeight } = total;
              const amount = formatMulchEstimate(total, locale);
              return (
                <div key={key} className="flex flex-wrap justify-between gap-x-3">
                  <dt className="min-w-0 break-words">{name}</dt>
                  <dd className="tabular-nums">
                    {amount && (layersWithoutDepth ? t('mulch.partialEstimate', { quantity: amount }) : amount)}
                    {layersWithoutDepth > 0 && (
                      <span className={`block text-xs ${mutedText}`}>
                        {t(layersWithoutDepth === 1 ? 'mulch.missingDepthOne' : 'mulch.missingDepthMany', {
                          count: layersWithoutDepth.toLocaleString(locale),
                        })}
                      </span>
                    )}
                    {layersWithoutWeight > 0 && (
                      <span className={`block text-xs ${mutedText}`}>
                        {t(layersWithoutWeight === 1 ? 'mulch.missingWeightOne' : 'mulch.missingWeightMany', {
                          count: layersWithoutWeight.toLocaleString(locale),
                        })}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <Hint>{t('mulch.basis')}</Hint>
        </>
      )}
      {showLayers && (
        <div className="space-y-3">
          <h4 className="font-medium">{t('workspace.mulchOrder')}</h4>
          {areas.map((area) => (
            <div key={area.id}>
              <p className="font-medium break-words">
                {display.area(area, t)} · {formatArea(area.widthCm * area.lengthCm, locale)}
              </p>
              <ol className="list-decimal space-y-1 pl-5">
                {area.mulch.map((layer) => (
                  <li key={layer.id} className="break-words">
                    {display.material(layer.material)}
                    <MulchLayerAmount area={area} layer={layer} />
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
