import { areaMulchPlan, sowingQuantity } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { areaPlantCounts } from '@/domain/layout/plantingGeometry';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { MulchEstimateSummary } from '@/features/layout-editor/mulch/components/MulchEstimateSummary';
import { PlantingSummary } from '@/features/layout-editor/planting/components/PlantingSummary';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText, dangerText, recapBox } from '@/shared/ui/classNames';
import { formatArea } from '@/shared/units/area';
import { formatGrams } from '@/shared/units/mass';

import { DeleteAllAreas } from './DeleteAllAreas';

// How each kind of area is planted, as the recap names it.
const plantingLabels = {
  broadcast: 'editor.broadcast',
  unplanted: 'editor.unplanted',
  rows: 'editor.plantRows',
} as const satisfies Record<PlanArea['kind'], TranslationKey>;

export function BedRecap({
  bed,
  editor,
  areaDeletionDisabled,
}: {
  bed: Bed;
  editor: BedEditor;
  areaDeletionDisabled: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { draft, rows, preview, advice } = editor;
  const surface = bed.widthCm * bed.lengthCm,
    assigned = draft.plan.areas.reduce((total, area) => total + area.widthCm * area.lengthCm, 0);
  const totals = new Map<string, { name: string; plants: number; areas: number }>();
  rows.forEach((area, index) => {
    const seen = new Set<string>();
    for (const component of areaPlantCounts(area, preview, index)) {
      const key = plantSelectionKey(component.crop),
        total = totals.get(key) ?? { name: display.plant(component.crop), plants: 0, areas: 0 };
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
      <dl className={recapBox}>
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
        <p role="alert" className={dangerText}>
          {t('editor.invalidQuantities')}
        </p>
      )}
      {!editor.validation && rows.length > 0 && (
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
            <PlantingSummary bed={bed} plan={draft.plan} preview={preview} advice={advice} />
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
              {t(plantingLabels[area.kind])}
            </p>
            {area.kind === 'broadcast' && !editor.validation && (
              <p>
                {display.seed(area.sowing)} · {area.density} g/m² · {t('editor.totalSeed')}:{' '}
                {formatGrams(sowingQuantity(area).total, locale)}
              </p>
            )}
          </div>
        ))}
      <p className={mutedText}>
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
