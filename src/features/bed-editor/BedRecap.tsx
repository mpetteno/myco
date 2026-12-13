import { useI18n } from '../../shared/i18n/I18nProvider';
import { formatArea } from '../../shared/units/area';
import { formatGrams } from '../../shared/units/mass';
import { areaMulchPlan, sowingQuantity } from '../area-editor/areaPlan';
import type { Bed } from '../beds/bed';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { MulchEstimateSummary } from '../mulch/MulchEstimateSummary';
import { areaPlantCounts } from '../planting/plantingGeometry';
import { plantSelectionKey } from '../planting/plantingPlan';
import { PlantingSummary } from '../planting/PlantingSummary';
import { DeleteAllAreas } from './DeleteAllAreas';
import type { useBedEditor } from './useBedEditor';

export function BedRecap({
  bed,
  editor,
  areaDeletionDisabled,
}: {
  bed: Bed;
  editor: ReturnType<typeof useBedEditor>;
  areaDeletionDisabled: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { draft, rows, preview, advice } = editor;
  const surface = bed.widthCm * bed.lengthCm,
    assigned = draft.plan.areas.reduce((total, area) => total + area.widthCm * area.lengthCm, 0);
  const totals = new Map<string, { name: string; plants: number; areas: number }>();
  rows.areas.forEach((_, index) => {
    const seen = new Set<string>();
    for (const component of areaPlantCounts(rows, preview, index)) {
      const key = plantSelectionKey(component.plant),
        total = totals.get(key) ?? { name: display.plant(component.plant), plants: 0, areas: 0 };
      total.plants += component.plants;
      if (!seen.has(key)) total.areas++;
      seen.add(key);
      totals.set(key, total);
    }
  });
  return (
    <div className="space-y-4 text-sm">
      <p className="font-medium">
        {bed.name} · {bed.widthCm} × {bed.lengthCm} cm
      </p>
      <dl className="space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-950">
        <div className="flex justify-between gap-3">
          <dt>{t('editor.bedSurface')}</dt>
          <dd>{formatArea(surface, locale)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.areas')}</dt>
          <dd>{draft.plan.areas.length}</dd>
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
      {!draft.plan.areas.length && <p>{t('editor.noAreas')}</p>}
      {editor.validation && (
        <p role="alert" className="text-red-700 dark:text-red-400">
          {t('editor.invalidQuantities')}
        </p>
      )}
      {!editor.validation && rows.areas.length > 0 && (
        <>
          <section aria-label={t('editor.plantsByType')} className="space-y-2">
            <h3 className="font-semibold">{t('editor.plantsByType')}</h3>
            <ul className="space-y-2">
              {[...totals.entries()]
                .sort(([, a], [, b]) => a.name.localeCompare(b.name))
                .map(([id, total]) => (
                  <li key={id} className="flex justify-between gap-3">
                    <span>{total.name}</span>
                    <span>
                      {t('editor.bedTotals', {
                        plants: total.plants,
                        areas: total.areas,
                        label: t(total.areas === 1 ? 'editor.areaSingular' : 'editor.areaPlural'),
                      })}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
          <section aria-label={t('editor.areaRecap')} className="space-y-2">
            <h3 className="font-semibold">{t('editor.plantRows')}</h3>
            <PlantingSummary
              bed={bed}
              plan={rows}
              preview={preview}
              advice={advice}
              showLegacySpacingWarnings={false}
            />
          </section>
        </>
      )}
      {draft.plan.areas
        .filter((area) => area.kind !== 'rows' || area.purpose === 'green_manure')
        .map((area) => (
          <div key={area.id} className="space-y-1 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
            <p className="font-medium">
              {display.area(area, t)} · {formatArea(area.widthCm * area.lengthCm, locale)}
            </p>
            <p>
              {area.purpose === 'green_manure' ? t('editor.greenManure') : t('editor.harvestCrop')} ·{' '}
              {area.kind === 'broadcast'
                ? t('editor.broadcast')
                : area.kind === 'unplanted'
                  ? t('editor.unplanted')
                  : t('editor.plantRows')}
            </p>
            {area.kind === 'broadcast' && !editor.validation && (
              <p>
                {display.seed(area.sowing)} · {area.density} g/m² · {t('editor.totalSeed')}:{' '}
                {formatGrams(sowingQuantity(area).total, locale)}
              </p>
            )}
          </div>
        ))}
      <p className="text-stone-600 dark:text-stone-400">
        {t('editor.mulchRecap', {
          areas: draft.plan.areas.filter((area) => area.mulch.length).length,
          layers: draft.plan.areas.reduce((total, area) => total + area.mulch.length, 0),
        })}
      </p>
      <MulchEstimateSummary areas={areaMulchPlan(draft.plan, (area) => display.area(area, t)).areas} showLayers />
      {!draft.selected && draft.plan.areas.length > 0 && (
        <DeleteAllAreas bedName={bed.name} disabled={areaDeletionDisabled} onDelete={editor.removeAllAreas} />
      )}
    </div>
  );
}
