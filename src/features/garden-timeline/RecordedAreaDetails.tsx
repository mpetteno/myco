import { useI18n } from '../../shared/i18n/I18nProvider';
import { formatArea } from '../../shared/units/area';
import { formatGrams } from '../../shared/units/mass';
import { sowingQuantity } from '../area-editor/areaPlan';
import type { PlanArea } from '../area-editor/areaPlan';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { MulchLayerAmount } from '../mulch/MulchEstimateSummary';
import type { PlantingPreview } from '../planting/plantingGeometry';
import { plantedPatternComponents } from '../planting/rowPattern';
import type { RowPattern } from '../planting/rowPattern';
import type { SeedbedChange } from '../seedbed/recordedSeedbed';

const patternName = {
  single: 'editor.singleCrop',
  alternating: 'editor.alternatingRows',
  'in-row': 'editor.alternatingPlants',
} as const satisfies Record<RowPattern['kind'], string>;

export function RecordedAreaDetails({
  area,
  counts,
  transplants,
  showName = true,
}: {
  area: PlanArea;
  counts?: PlantingPreview['counts'][number];
  transplants?: SeedbedChange[];
  showName?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const pattern: RowPattern | undefined =
    area.kind !== 'rows'
      ? undefined
      : 'pattern' in area
        ? area.pattern
        : { kind: 'single', plant: area.plant, plantSpacingCm: area.plantSpacingCm };
  const quantity = area.kind === 'broadcast' ? sowingQuantity(area) : undefined;
  const format = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 4 });
  return (
    <div className="space-y-3 text-sm">
      <div>
        {showName && (
          <h3 className="font-semibold break-words">
            {area.kind === 'unplanted' && area.name ? area.name : display.area(area, t)}
          </h3>
        )}
        <p className="text-xs text-stone-600 dark:text-stone-400">
          {area.widthCm} × {area.lengthCm} cm · {formatArea(area.widthCm * area.lengthCm, locale)}
        </p>
      </div>
      <dl className="grid gap-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-950 [&_dd]:font-medium [&_dt]:text-stone-600 dark:[&_dt]:text-stone-400">
        <div>
          <dt>{t('editor.plantingMethod')}</dt>
          <dd>
            {t(
              area.kind === 'rows'
                ? 'editor.plantRows'
                : area.kind === 'broadcast'
                  ? 'editor.broadcast'
                  : 'editor.unplanted',
            )}
          </dd>
        </div>
        {area.kind !== 'unplanted' && (
          <div>
            <dt>{t('editor.purpose')}</dt>
            <dd>{t(area.purpose === 'green_manure' ? 'editor.greenManure' : 'editor.harvestCrop')}</dd>
          </div>
        )}
        {area.kind === 'rows' && pattern && (
          <>
            <div>
              <dt>{t('editor.pattern')}</dt>
              <dd>{t(patternName[pattern.kind])}</dd>
            </div>
            {pattern.kind === 'in-row' && (
              <div>
                <dt>{t('editor.arrangement')}</dt>
                <dd>{t(`editor.${pattern.sequence}`)}</dd>
              </div>
            )}
            <div>
              <dt>{t('workspace.rowDirection')}</dt>
              <dd>{t(area.rowDirection === 'width' ? 'editor.alongWidth' : 'editor.alongLength')}</dd>
            </div>
            <div>
              <dt>{t('workspace.savedRowSpacing')}</dt>
              <dd>{format(area.rowSpacingCm)} cm</dd>
            </div>
            {counts && (
              <div>
                <dt>
                  {t(
                    transplants && !('occupiedPlantPositions' in area) ? 'seedbed.plannedQuantities' : 'editor.summary',
                  )}
                </dt>
                <dd>{t('editor.areaPlantCount', { plants: counts.plants, rows: counts.rows })}</dd>
              </div>
            )}
            {!!transplants?.length && (
              <div>
                <dt>{t('seedbed.actualTransplanted')}</dt>
                <dd>
                  <ul>
                    {transplants.map((change, index) => (
                      <li key={index}>
                        {display.plant(change.plant)} · {t('seedbed.transplantedCount', { count: change.transplanted })}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </>
        )}
        {area.kind === 'broadcast' && quantity && (
          <>
            <div>
              <dt>{t('workspace.seed')}</dt>
              <dd>{display.seed(area.sowing)}</dd>
            </div>
            <div>
              <dt>{t('workspace.seedRate')}</dt>
              <dd>{format(area.density)} g/m²</dd>
            </div>
            <div>
              <dt>{t('editor.totalSeed')}</dt>
              <dd>{formatGrams(quantity.total, locale)}</dd>
            </div>
          </>
        )}
      </dl>
      {pattern && (
        <section>
          <h4 className="font-semibold">{t('workspace.savedPlantSpacing')}</h4>
          <ol className="mt-1 space-y-1">
            {plantedPatternComponents(
              pattern,
              'pendingTransplantCropKeys' in area ? area.pendingTransplantCropKeys : undefined,
              'occupiedPlantPositions' in area ? area.occupiedPlantPositions : undefined,
            ).map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-words">{display.plant(item.plant)}</span>
                <span className="shrink-0">{format(item.plantSpacingCm)} cm</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {area.kind === 'broadcast' && area.sowing.kind === 'mixture' && (
        <section>
          <h4 className="font-semibold">{t('workspace.mixtureComposition')}</h4>
          <ul className="mt-1 space-y-1">
            {area.sowing.mixture.components.map((item) => (
              <li key={`${item.plant.id}:${item.plant.cultivarId ?? ''}`} className="flex justify-between gap-2">
                <span className="min-w-0 break-words">{display.plant(item.plant)}</span>
                <span>{format(item.percentage)}%</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {area.mulch.length > 0 && (
        <section>
          <h4 className="font-semibold">{t('workspace.mulchOrder')}</h4>
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            {area.mulch.map((layer) => (
              <li className="break-words" key={layer.id}>
                {display.material(layer.material, true)}
                <MulchLayerAmount area={area} layer={layer} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
