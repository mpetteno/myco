import { estimateMulchLayer, formatMulchEstimate, totalMulchEstimates } from '@/domain/layout/mulchEstimate';
import type { MulchArea, MulchLayer } from '@/domain/layout/mulchPlan';
import { useCatalogueText } from '@/features/catalogue-localization/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatArea } from '@/shared/units/area';

export function MulchLayerAmount({
  area,
  layer,
}: {
  area: Pick<MulchArea, 'widthCm' | 'lengthCm'>;
  layer: MulchLayer;
}) {
  const { t, locale } = useI18n();
  const estimate = estimateMulchLayer(area, layer);
  if (!estimate) return null;
  return <> · {formatMulchEstimate(estimate, locale) || t('mulch.depthNeeded')}</>;
}

export function MulchEstimateSummary({
  areas,
  showLayers = false,
}: {
  areas: readonly MulchArea[];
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
          <dl className="space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-950">
            {totals.map((total) => {
              const { key, name, missingDepth, missingWeight } = total;
              const amount = formatMulchEstimate(total, locale);
              return (
                <div key={key} className="flex flex-wrap justify-between gap-x-3">
                  <dt className="min-w-0 break-words">{name}</dt>
                  <dd className="tabular-nums">
                    {amount && (missingDepth ? t('mulch.partialEstimate', { quantity: amount }) : amount)}
                    {missingDepth > 0 && (
                      <span className="block text-xs text-stone-600 dark:text-stone-400">
                        {t(missingDepth === 1 ? 'mulch.missingDepthOne' : 'mulch.missingDepthMany', {
                          count: missingDepth.toLocaleString(locale),
                        })}
                      </span>
                    )}
                    {missingWeight > 0 && (
                      <span className="block text-xs text-stone-600 dark:text-stone-400">
                        {t(missingWeight === 1 ? 'mulch.missingWeightOne' : 'mulch.missingWeightMany', {
                          count: missingWeight.toLocaleString(locale),
                        })}
                      </span>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="text-xs text-stone-600 dark:text-stone-400">{t('mulch.basis')}</p>
        </>
      )}
      {showLayers && (
        <div className="space-y-3">
          <h4 className="font-medium">{t('workspace.mulchOrder')}</h4>
          {areas.map((area) => (
            <div key={area.id}>
              <p className="font-medium break-words">
                {area.name} · {formatArea(area.widthCm * area.lengthCm, locale)}
              </p>
              <ol className="list-decimal space-y-1 pl-5">
                {area.layers.map((layer) => (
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
