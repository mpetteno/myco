import { useMemo } from 'react';
import type { ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { capacityLitres, COVERAGE_CAPACITY_FRACTION, DEFAULT_COMPOST_DEPTH_CM } from '@/domain/layout/composter';
import { getGardenRecap } from '@/domain/layout/summarizeGarden';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { CompostWeightBasis, createCompostQuantityFormatter } from '@/features/composters/CompostQuantity';
import { MulchEstimateSummary } from '@/features/layout-editor/mulch/MulchEstimateSummary';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatArea } from '@/shared/units/area';
import { formatGrams } from '@/shared/units/mass';
import { CM3_PER_LITRE } from '@/shared/units/volume';

export function GardenRecap({
  garden,
  scope = 'garden',
  phone,
  afterCrops,
}: {
  garden: GardenDocument;
  scope?: 'garden' | 'bed';
  phone?: boolean;
  afterCrops?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const recap = useMemo(
    () => getGardenRecap(garden.beds, { ...display, area: (area) => display.area(area, t) }),
    [garden.beds, display, t],
  );
  const surfaceCm2 = garden.dimensions.widthCm * garden.dimensions.lengthCm;
  const areaOutsideBedsCm2 = surfaceCm2 - recap.occupiedAreaCm2;
  const neededLitres = (recap.occupiedAreaCm2 * DEFAULT_COMPOST_DEPTH_CM) / CM3_PER_LITRE;
  const estimatedLitres =
    scope === 'garden'
      ? (garden.composters ?? []).reduce((total, bin) => total + capacityLitres(bin), 0) * COVERAGE_CAPACITY_FRACTION
      : 0;
  const shortfallLitres = neededLitres - estimatedLitres;
  const additionalLitres = shortfallLitres > Number.EPSILON * neededLitres ? shortfallLitres : 0;
  const formatQuantity = createCompostQuantityFormatter(locale);
  const compost = scope === 'garden' && (
    <section aria-label={t('composter.summary')} className="space-y-2">
      <h3 className="font-semibold">{t('composter.summary')}</h3>
      <dl className="space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-950">
        <div className="flex justify-between gap-3">
          <dt>{t('composter.summaryRequired', { depth: DEFAULT_COMPOST_DEPTH_CM.toLocaleString(locale) })}</dt>
          <dd className="shrink-0 text-right tabular-nums">{formatQuantity(neededLitres)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('composter.summaryOutput')}</dt>
          <dd className="shrink-0 text-right tabular-nums">{formatQuantity(estimatedLitres)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('composter.summaryShortfall')}</dt>
          <dd className="shrink-0 text-right tabular-nums">{formatQuantity(additionalLitres)}</dd>
        </div>
      </dl>
      <p className="text-xs text-stone-600 dark:text-stone-400">
        {t('composter.summaryBasis', {
          percent: COVERAGE_CAPACITY_FRACTION.toLocaleString(locale, { style: 'percent' }),
        })}
      </p>
      <CompostWeightBasis />
    </section>
  );
  const surface = (
    <div className="flex justify-between gap-3">
      <dt>{scope === 'bed' ? t('editor.bedSurface') : t('editor.gardenSurface')}</dt>
      <dd>{formatArea(surfaceCm2, locale)}</dd>
    </div>
  );
  const footprint = scope === 'garden' && (
    <>
      <div className="flex justify-between gap-3">
        <dt>{t('editor.occupiedBeds')}</dt>
        <dd className="shrink-0">{formatArea(recap.occupiedAreaCm2, locale)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt>{t('editor.areaOutsideBeds')}</dt>
        <dd className="shrink-0">{formatArea(areaOutsideBedsCm2, locale)}</dd>
      </div>
    </>
  );
  const mulch = <MulchEstimateSummary areas={recap.mulchAreas} showLayers={scope === 'bed'} />;
  return (
    <div className="space-y-4 text-sm">
      {!phone && (
        <p className="text-stone-600 dark:text-stone-400">
          {scope === 'garden' && `${garden.name} · `}
          {garden.dimensions.widthCm} × {garden.dimensions.lengthCm} cm
        </p>
      )}
      <dl
        className={
          phone
            ? 'space-y-2 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-900'
            : 'space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-950'
        }
      >
        {!phone && surface}
        {scope === 'garden' && (
          <div className="flex justify-between gap-3">
            <dt>{t('editor.beds')}</dt>
            <dd>{garden.beds.length}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt>{t('editor.totalPlants')}</dt>
          <dd>{recap.invalidBeds.length ? '—' : recap.totalPlants.toLocaleString(locale)}</dd>
        </div>
        {!phone && footprint}
      </dl>
      {!phone && compost}
      {recap.invalidBeds.length ? (
        <p role="alert" className="text-red-700 dark:text-red-400">
          {t('editor.invalidTotals', { beds: recap.invalidBeds.join(', ') })}
        </p>
      ) : recap.plants.length ? (
        <section aria-label={t('editor.gardenPlantsByType')} className="space-y-2">
          <h3 className="font-semibold">{t('editor.plantsByType')}</h3>
          <ul className="space-y-2">
            {recap.plants.map((plant) => (
              <li key={plant.id} className="flex justify-between gap-3">
                <span className="min-w-0 break-words">{plant.name}</span>
                <span className="shrink-0">{t('editor.plants', { count: plant.plants.toLocaleString(locale) })}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : recap.sowings.length ? null : (
        <p className="text-stone-600 dark:text-stone-400">
          {garden.beds.length ? t('editor.emptyRows') : t('editor.noBeds')}
        </p>
      )}
      {recap.sowings.length > 0 && (
        <section aria-label={t('editor.broadcastQuantities')} className="space-y-2">
          <h3 className="font-semibold">{t('editor.broadcastQuantities')}</h3>
          <ul className="space-y-2">
            {recap.sowings.map((sowing) => (
              <li key={sowing.id}>
                <span className="font-medium">{sowing.name}</span> · {formatGrams(sowing.quantity, locale)}
                {(scope === 'garden' || sowing.greenManure) && (
                  <span className="block text-xs text-stone-600 dark:text-stone-400">
                    {scope === 'garden' && sowing.bedName}
                    {sowing.greenManure
                      ? scope === 'garden'
                        ? ` · ${t('editor.greenManure')}`
                        : t('editor.greenManure')
                      : ''}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {afterCrops}
      {phone ? (
        <details className="rounded-xl border border-stone-200 bg-white px-3 dark:border-stone-700 dark:bg-stone-900">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">
            {t(scope === 'bed' ? 'phone.bedDetails' : 'phone.recapDetails')}
          </summary>
          <div className="space-y-4 pb-3">
            <dl className="space-y-2">
              {surface}
              {footprint}
            </dl>
            {compost}
            {mulch}
          </div>
        </details>
      ) : (
        mulch
      )}
    </div>
  );
}
