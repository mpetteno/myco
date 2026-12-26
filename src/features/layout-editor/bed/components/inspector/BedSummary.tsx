import { mulchedAreas, sowingQuantity } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { plantTotalsByCrop } from '@/domain/layout/planPreview';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { fieldProblemName } from '@/features/layout-editor/bed/utils/fieldProblemNames';
import { MulchEstimateSummary } from '@/features/layout-editor/mulch/components/MulchEstimateSummary';
import { PlantingSummary } from '@/features/layout-editor/planting/components/PlantingSummary';
import { messageText } from '@/shared/i18n/i18n';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText, summaryBox } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { formatArea } from '@/shared/units/area';
import { formatSize } from '@/shared/units/length';
import { formatGrams } from '@/shared/units/mass';

import { DeleteAllAreas } from './DeleteAllAreas';

// How each kind of area is planted, as the summary names it.
const plantingLabels = {
  broadcast: 'editor.broadcast',
  unplanted: 'editor.unplanted',
  rows: 'editor.plantRows',
} as const satisfies Record<PlanArea['kind'], TranslationKey>;

type Props = {
  bed: Bed;
  plan: BedPlanView;
  /** Guards removing every area. */
  removeDisabled: boolean;
  onRemoveAll: () => void;
};

/** The bed's summary: its surface and areas, the plants by crop, the rows, broadcast sowing and mulch. */
export function BedSummary({ bed, plan, removeDisabled, onRemoveAll }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { areaPlan, rows, preview, advice, validationError, fieldProblem } = plan;
  const surface = bed.widthCm * bed.lengthCm,
    assigned = areaPlan.areas.reduce((total, area) => total + area.widthCm * area.lengthCm, 0);
  const totals = plantTotalsByCrop(preview, display.crop);
  return (
    <div className="space-y-4 text-sm">
      <p className="font-medium">
        {bed.name} · {formatSize(bed, locale)}
      </p>
      <dl className={summaryBox}>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.bedSurface')}</dt>
          <dd>{formatArea(surface, locale)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.areas')}</dt>
          <dd>{areaPlan.areas.length}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.assignedAreas')}</dt>
          <dd>{formatArea(assigned, locale)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.outsideAreas')}</dt>
          <dd>{formatArea(Math.max(0, surface - assigned), locale)}</dd>
        </div>
      </dl>
      {!areaPlan.areas.length && <p>{t('editor.noAreas')}</p>}
      <ErrorText role="alert">
        {validationError &&
          (fieldProblem
            ? t('editor.invalidQuantitiesField', {
                area: areaPlan.areas.indexOf(fieldProblem.area) + 1,
                field: messageText(t, fieldProblemName(fieldProblem)),
              })
            : t('editor.invalidQuantities'))}
      </ErrorText>
      {!validationError && rows.length > 0 && (
        <>
          <section aria-label={t('editor.plantsByType')} className="space-y-2">
            <h3 className="font-semibold">{t('editor.plantsByType')}</h3>
            <ul className="space-y-2">
              {totals
                .sort((a, b) => a.name.localeCompare(b.name, locale))
                .map((total) => (
                  <li key={total.id} className="flex justify-between gap-3">
                    <span>{total.name}</span>
                    <span>{t('editor.bedTotals', { plants: total.plants, areas: total.areas })}</span>
                  </li>
                ))}
            </ul>
          </section>
          <section aria-label={t('editor.areaRecap')} className="space-y-2">
            <h3 className="font-semibold">{t('editor.plantRows')}</h3>
            <PlantingSummary bed={bed} plan={areaPlan} preview={preview} advice={advice} />
          </section>
        </>
      )}
      {areaPlan.areas
        .filter((area) => area.kind !== 'rows' || area.purpose === 'green_manure')
        .map((area) => (
          <div key={area.id} className="space-y-1 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
            <p className="font-medium">
              {display.area(area, t)} · {formatArea(area.widthCm * area.lengthCm, locale)}
            </p>
            <p>
              {area.purpose === 'green_manure' ? t('editor.greenManure') : t('editor.harvestCrop')} ·{' '}
              {t(plantingLabels[area.kind])}
            </p>
            {area.kind === 'broadcast' && !validationError && (
              <p>
                {display.sowing(area.sowing)} · {area.density.toLocaleString(locale)} g/m² · {t('editor.totalSeed')}:{' '}
                {formatGrams(sowingQuantity(area).total, locale)}
              </p>
            )}
          </div>
        ))}
      <p className={mutedText}>
        {t('editor.mulchRecap', {
          areas: areaPlan.areas.filter((area) => area.mulch.length).length,
          layers: areaPlan.areas.reduce((total, area) => total + area.mulch.length, 0),
        })}
      </p>
      <MulchEstimateSummary areas={mulchedAreas(areaPlan)} showLayers />
      {!plan.selected && areaPlan.areas.length > 0 && (
        <DeleteAllAreas bedName={bed.name} disabled={removeDisabled} onDelete={onRemoveAll} />
      )}
    </div>
  );
}
