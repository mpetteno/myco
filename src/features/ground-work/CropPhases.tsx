import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import type { useBedEditor } from '../bed-editor/useBedEditor';
import { plantSelectionKey } from '../planting/plantingPlan';
import { formatPlanningDay } from '../suggestions/activityTiming';
import { areaPlants } from '../suggestions/groundHistory';
import type { PlanArea } from '../area-editor/areaPlan';
import type { ReferenceData } from '../catalogue-reference/referenceModel';
import { irrigationForArea } from './preparation';
import { formatAmount } from './groundWork';
import { usePlanningReferences } from '../suggestions/usePlanningReferences';

export function AreaCropCare({ area, references }: { area: PlanArea; references: ReferenceData | null }) {
  const { t } = useI18n();
  return <details className="space-y-3 border-t border-stone-200 pt-3 dark:border-stone-700">
    <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t('phase.preparationAndIrrigation')}</summary>
    <div className="space-y-2 text-sm">
      <h5 className="font-semibold">{t('phase.preparation')}</h5>
      <p>{t('phase.preparationHelp')}</p>
    </div>
    <IrrigationAdvice area={area} references={references} />
  </details>;
}

export function CropPhases({ editor, focused = false }: { editor: ReturnType<typeof useBedEditor>; focused?: boolean }) {
  const { t } = useI18n();
  if (!editor.suggestions.enabled) return null;
  const { plan, selected } = editor.draft;
  const areas = focused ? selected ? [selected] : [] : plan.areas;
  return <section className="space-y-2 border-t border-stone-200 pt-2 dark:border-stone-700">
    <details className="space-y-2">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">{t('phase.preparation')}</summary>
      <p className="text-sm">{t('phase.preparationHelp')}</p>
    </details>
    <CropMaintenance areas={areas} references={editor.suggestions.references} focused={focused} />
  </section>;
}

export function RecordedCropMaintenance({ userId, areas, focused }: { userId: string; areas: PlanArea[]; focused: boolean }) {
  const { t } = useI18n();
  const { references, loaded, error, retry } = usePlanningReferences(userId);
  return <CropMaintenance areas={areas} references={references} focused={focused} status={!loaded
    ? <p role="status">{t('suggestions.loading')}</p>
    : error ? <div className="space-y-2"><p role="status">{t('suggestions.referencesFailed')}</p>
      <Button type="button" variant="secondary" onClick={retry}>{t('suggestions.retry')}</Button></div> : undefined} />;
}

function CropMaintenance({ areas, references, focused, status }: { areas: PlanArea[]; references: ReferenceData | null;
  focused: boolean; status?: React.ReactNode }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return <details className="space-y-3">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">{t('phase.maintenance')}</summary>
      {!areas.length ? <p className="text-sm">{t('phase.noCrop')}</p> : status ??
        areas.map((area, index) => <section key={area.id} className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
          {!focused && <h4 className="font-medium">{t('editor.areaNumber', { number: index + 1 })} · {display.area(area, t)}</h4>}
          <IrrigationAdvice area={area} references={references} />
        </section>)}
  </details>;
}

export function IrrigationAdvice({ area, references, planTiming }: { area: PlanArea; references: ReferenceData | null;
  planTiming?: { plantingDate?: string; loading: boolean; error: boolean } }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const plants = areaPlants(area);
  if (!plants.length) return <p className="text-sm">{t('phase.noCrop')}</p>;
  const { crops, total } = references ? irrigationForArea(plants, references, area) : { crops: [], total: undefined };
  const plantingDate = planTiming?.plantingDate;
  return <div className="space-y-3 text-sm">
    <h5 className="font-semibold">{t('ground.irrigation')}</h5>
    {(planTiming || total !== undefined) && <dl className="flex flex-wrap gap-3 rounded-lg bg-sky-50 px-3 py-2.5 dark:bg-sky-950/40">
      {planTiming && <div className="min-w-0 flex-1 basis-44">
        <dt className="text-xs font-medium text-stone-600 dark:text-stone-300">{t('phase.firstWatering')}</dt>
        <dd aria-live="polite" className="mt-1">{plantingDate
          ? <time className="font-semibold" dateTime={plantingDate}>{formatPlanningDay(locale, plantingDate)}</time>
          : t('phase.choosePlantingForWatering')}</dd>
      </div>}
      {total !== undefined && <div className="min-w-0 flex-1 basis-44">
        <dt className="text-xs font-medium text-stone-600 dark:text-stone-300">{t('phase.waterAreaTotal')}</dt>
        <dd className="mt-1 font-semibold tabular-nums">{formatAmount(total, 'L', locale)}</dd>
      </div>}
    </dl>}
    {!references && <p role="status" className="text-stone-600 dark:text-stone-300">{t(planTiming?.loading ? 'suggestions.loading'
      : planTiming?.error ? 'suggestions.referencesFailed' : 'phase.waterMissing')}</p>}
    {total === undefined && crops.length > 1 && <p className="text-stone-600 dark:text-stone-300">{t('phase.waterMixed')}</p>}
    {!!crops.length && <ul aria-label={t('phase.waterByCrop')} className="divide-y divide-stone-200 rounded-lg border border-stone-200 dark:divide-stone-700 dark:border-stone-700">
      {crops.map(({ plant, rate, notes, notesSourceId, reduceBeforeHarvest, stopBeforeHarvest }) => <li key={plantSelectionKey(plant)} className="space-y-2 px-3 py-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="min-w-0 font-medium wrap-anywhere">{display.plant(plant)}</p>
          <p className="text-xs text-stone-600 tabular-nums dark:text-stone-300">{rate === undefined ? t('phase.waterMissing')
            : t('phase.waterPerArea', { amount: formatAmount(rate, 'L', locale) })}</p>
        </div>
        {notes && <p className="whitespace-pre-wrap wrap-anywhere">{notesSourceId ? display.field('plant_guidance', notesSourceId, 'watering_notes', notes) : notes}</p>}
        {(reduceBeforeHarvest || stopBeforeHarvest) && <ul className="list-disc space-y-1 ps-4 text-stone-600 dark:text-stone-300">
          {reduceBeforeHarvest && <li>{t('catalogue.label.reduce_water_before_harvest')}</li>}
          {stopBeforeHarvest && <li>{t('catalogue.label.stop_water_before_harvest')}</li>}
        </ul>}
      </li>)}
    </ul>}
  </div>;
}
