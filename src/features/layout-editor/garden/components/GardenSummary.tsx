import { useMemo } from 'react';
import type { ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { gardenTotals } from '@/domain/layout/gardenTotals';
import type { GardenTotals } from '@/domain/layout/gardenTotals';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { GardenMulchSummary } from '@/features/layout-editor/mulch/components/GardenMulchSummary';
import { MulchEstimateSummary } from '@/features/layout-editor/mulch/components/MulchEstimateSummary';
import { MulchTypesSummary } from '@/features/layout-editor/mulch/components/MulchTypesSummary';
import { PlantsByCrop } from '@/features/layout-editor/planting/components/PlantsByCrop';
import {
  CropColorIndexContext,
  useGardenCropColors,
} from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import type { EditorContext } from '@/shared/navigation/address';
import { mutedText, raisedGround, summaryBox } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { StatusText } from '@/shared/ui/StatusText';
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
  scope?: EditorContext;
  phoneLayout?: boolean;
  afterCrops?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // Kept by hand: the totals check the plan of every bed.
  const totals = useMemo(() => gardenTotals(garden.beds, display), [garden.beds, display]);
  const cropColors = useGardenCropColors(garden.beds);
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
  const mulch =
    scope === 'garden' ? (
      <GardenMulchSummary beds={totals.plannedBeds} bedCount={garden.beds.length} />
    ) : (
      <>
        <MulchTypesSummary areas={garden.beds.flatMap((bed) => bed.areaPlan?.areas ?? [])} />
        <MulchEstimateSummary areas={totals.plannedBeds.flatMap(({ areas }) => areas)} />
      </>
    );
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
      <CropColorIndexContext value={cropColors}>
        <PlantTotals totals={totals} scope={scope} emptyLine={t(garden.beds.length ? 'editor.emptyRows' : noBeds)} />
      </CropColorIndexContext>
      {totals.sowings.length > 0 && (
        <section aria-label={t('editor.broadcastQuantities')} className="space-y-2">
          <h3 className="font-semibold">{t('editor.broadcastQuantities')}</h3>
          <ul className="space-y-2">
            {totals.sowings.map((sowing) => (
              <li key={sowing.id}>
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 font-medium break-words">{sowing.name}</span>
                  <span className="shrink-0 tabular-nums">{formatGrams(sowing.quantity, locale)}</span>
                </span>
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
        <Disclosure className={raisedGround} title={t(scope === 'bed' ? 'phone.bedDetails' : 'phone.recapDetails')}>
          <dl className="space-y-2">
            {surface}
            {footprint}
          </dl>
          {compost}
          {mulch}
        </Disclosure>
      ) : (
        mulch
      )}
    </div>
  );
}

function PlantTotals({ totals, scope, emptyLine }: { totals: GardenTotals; scope: EditorContext; emptyLine: string }) {
  const { t, locale } = useI18n();
  if (totals.invalidBeds.length)
    return <StatusText alert>{t('editor.invalidTotals', { beds: formatList(totals.invalidBeds, locale) })}</StatusText>;
  if (totals.crops.length)
    return (
      <section aria-label={t('editor.gardenPlantsByType')} className="space-y-2">
        <h3 className="font-semibold">{t('editor.plantsByType')}</h3>
        <PlantsByCrop totals={totals.crops} showAreas={scope === 'bed'} />
      </section>
    );
  if (totals.sowings.length) return null;
  return <p className={mutedText}>{emptyLine}</p>;
}

function greenManureNote(t: Translator, scope: EditorContext, greenManure: boolean | undefined) {
  if (!greenManure) return '';
  return scope === 'garden' ? ` · ${t('editor.greenManure')}` : t('editor.greenManure');
}
