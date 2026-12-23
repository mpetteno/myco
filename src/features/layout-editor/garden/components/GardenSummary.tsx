import { useMemo } from 'react';
import type { ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { gardenTotals } from '@/domain/layout/gardenTotals';
import type { GardenTotals } from '@/domain/layout/gardenTotals';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { MulchEstimateSummary } from '@/features/layout-editor/mulch/components/MulchEstimateSummary';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText, dangerText, summaryBox } from '@/shared/ui/classNames';
import { formatArea } from '@/shared/units/area';
import { formatSize } from '@/shared/units/length';
import { formatGrams } from '@/shared/units/mass';

import { CompostSummary } from './CompostSummary';

export function GardenSummary({
  garden,
  scope = 'garden',
  phoneLayout,
  afterCrops,
}: {
  garden: GardenDocument;
  scope?: 'garden' | 'bed';
  phoneLayout?: boolean;
  afterCrops?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // Kept by hand: the totals check the plan of every bed.
  const totals = useMemo(() => gardenTotals(garden.beds, display, locale), [garden.beds, display, locale]);
  const surfaceCm2 = garden.dimensions.widthCm * garden.dimensions.lengthCm;
  const areaOutsideBedsCm2 = surfaceCm2 - totals.occupiedAreaCm2;
  const compost = scope === 'garden' && (
    <CompostSummary occupiedAreaCm2={totals.occupiedAreaCm2} composters={garden.composters} />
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
        <dd className="shrink-0">{formatArea(totals.occupiedAreaCm2, locale)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt>{t('editor.areaOutsideBeds')}</dt>
        <dd className="shrink-0">{formatArea(areaOutsideBedsCm2, locale)}</dd>
      </div>
    </>
  );
  // On a phone the summary is on the recap, away from Add bed.
  const noBeds = phoneLayout ? 'phone.noBeds' : 'editor.noBeds';
  const mulch = <MulchEstimateSummary areas={totals.mulchAreas} showLayers={scope === 'bed'} />;
  return (
    <div className="space-y-4 text-sm">
      {!phoneLayout && (
        <p className={mutedText}>
          {scope === 'garden' && `${garden.name} · `}
          {formatSize(garden.dimensions, locale)}
        </p>
      )}
      <dl
        className={
          phoneLayout
            ? 'space-y-2 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-900'
            : summaryBox
        }
      >
        {!phoneLayout && surface}
        {scope === 'garden' && (
          <div className="flex justify-between gap-3">
            <dt>{t('editor.beds')}</dt>
            <dd>{garden.beds.length}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt>{t('editor.totalPlants')}</dt>
          <dd>{totals.invalidBeds.length ? '—' : totals.totalPlants.toLocaleString(locale)}</dd>
        </div>
        {!phoneLayout && footprint}
      </dl>
      {!phoneLayout && compost}
      <PlantTotals totals={totals} emptyLine={t(garden.beds.length ? 'editor.emptyRows' : noBeds)} />
      {totals.sowings.length > 0 && (
        <section aria-label={t('editor.broadcastQuantities')} className="space-y-2">
          <h3 className="font-semibold">{t('editor.broadcastQuantities')}</h3>
          <ul className="space-y-2">
            {totals.sowings.map((sowing) => (
              <li key={sowing.id}>
                <span className="font-medium">{sowing.name}</span> · {formatGrams(sowing.quantity, locale)}
                {(scope === 'garden' || sowing.greenManure) && (
                  <span className={`block text-xs ${mutedText}`}>
                    {scope === 'garden' && sowing.bedName}
                    {greenManureNote(t, scope, sowing.greenManure)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {afterCrops}
      {phoneLayout ? (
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

function PlantTotals({ totals, emptyLine }: { totals: GardenTotals; emptyLine: string }) {
  const { t } = useI18n();
  if (totals.invalidBeds.length)
    return (
      <p role="alert" className={dangerText}>
        {t('editor.invalidTotals', { beds: totals.invalidBeds.join(', ') })}
      </p>
    );
  if (totals.crops.length)
    return (
      <section aria-label={t('editor.gardenPlantsByType')} className="space-y-2">
        <h3 className="font-semibold">{t('editor.plantsByType')}</h3>
        <ul className="space-y-2">
          {totals.crops.map((crop) => (
            <li key={crop.id} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">{crop.name}</span>
              <span className="shrink-0">{t('editor.plants', { count: crop.plants })}</span>
            </li>
          ))}
        </ul>
      </section>
    );
  if (totals.sowings.length) return null;
  return <p className={mutedText}>{emptyLine}</p>;
}

function greenManureNote(t: Translator, scope: 'garden' | 'bed', greenManure: boolean | undefined) {
  if (!greenManure) return '';
  return scope === 'garden' ? ` · ${t('editor.greenManure')}` : t('editor.greenManure');
}
