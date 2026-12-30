import type { SeedMixtureSnapshot } from '@/domain/catalogue/seedMixture';
import { sowingQuantity } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { AreaPreview } from '@/domain/layout/planPreview';
import { plantedPatternComponents, inRowSequenceLabels } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { spentText } from '@/domain/layout/spentPlants';
import type { SeedbedCropTotals } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { MulchLayerAmount } from '@/features/layout-editor/mulch/components/MulchLayerAmount';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { keyedByText } from '@/shared/ui/listKeys';
import { formatArea } from '@/shared/units/area';
import { formatLength, formatSize } from '@/shared/units/length';
import { formatGrams } from '@/shared/units/mass';

const patternName = {
  single: 'editor.singleCrop',
  alternating: 'editor.alternatingRows',
  'in-row': 'editor.alternatingPlants',
} as const satisfies Record<RowPattern['kind'], string>;

const methodName = {
  rows: 'editor.plantRows',
  broadcast: 'editor.broadcast',
  unplanted: 'editor.unplanted',
} as const satisfies Record<PlanArea['kind'], string>;

export function RecordedAreaDetails({
  area,
  counts,
  transplants,
  showName = true,
}: {
  area: PlanArea;
  counts?: AreaPreview;
  transplants?: readonly SeedbedCropTotals[];
  showName?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const pattern = area.kind === 'rows' ? area.pattern : undefined;
  const quantity = area.kind === 'broadcast' ? sowingQuantity(area) : undefined;
  const format = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 4 });
  return (
    <div className="space-y-3 text-sm">
      <div>
        {showName && <h3 className="font-semibold break-words">{display.area(area, t)}</h3>}
        <Hint>
          {formatSize(area, locale)} · {formatArea(area.widthCm * area.lengthCm, locale)}
        </Hint>
      </div>
      <dl className="grid gap-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-950 [&_dd]:font-medium [&_dt]:text-stone-600 dark:[&_dt]:text-stone-400">
        <div>
          <dt>{t('editor.plantingMethod')}</dt>
          <dd>{t(methodName[area.kind])}</dd>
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
                <dd>{t(inRowSequenceLabels[pattern.sequence])}</dd>
              </div>
            )}
            <div>
              <dt>{t('workspace.rowDirection')}</dt>
              <dd>{t(area.rowDirection === 'width' ? 'editor.alongWidth' : 'editor.alongLength')}</dd>
            </div>
            <div>
              <dt>{t('workspace.savedRowSpacing')}</dt>
              <dd>{formatLength(area.rowSpacingCm, locale)}</dd>
            </div>
            {area.maxPlants !== undefined && (
              <div>
                <dt>{t('editor.maxPlants')}</dt>
                <dd>{format(area.maxPlants)}</dd>
              </div>
            )}
            {counts && (
              <div>
                <dt>
                  {t(
                    transplants && !('occupiedPlantPositions' in area) ? 'seedbed.plannedQuantities' : 'editor.summary',
                  )}
                </dt>
                <dd>{t('editor.areaPlantCount', { plants: counts.plants, rows: counts.rows })}</dd>
                {spentText(t, counts) && <dd>{spentText(t, counts)}</dd>}
                {counts.emptyPlaces.length > 0 && (
                  <dd>
                    <span aria-hidden="true">○ </span>
                    {t('workspace.emptyPlaces', { count: counts.emptyPlaces.length })}
                  </dd>
                )}
              </div>
            )}
            {area.succession && (
              <div>
                <dt>{t('editor.successionTurns')}</dt>
                <dd>{t('editor.inTurnsCount', { turns: area.succession.turns })}</dd>
              </div>
            )}
            {!!transplants?.length && (
              <div>
                <dt>{t('seedbed.actualTransplanted')}</dt>
                <dd>
                  <ul>
                    {keyedByText(transplants, (change) => cropSelectionKey(change.crop)).map(
                      ({ key, item: change }) => (
                        <li key={key}>
                          {display.crop(change.crop)} · {t('seedbed.transplantedCount', { count: change.transplanted })}
                        </li>
                      ),
                    )}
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
              <dd>{display.sowing(area.sowing)}</dd>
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
              'occupiedPlantPositions' in area ? area.occupiedPlantPositions : undefined,
            ).map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-2">
                <span className="min-w-0 break-words">{display.planting(item.crop)}</span>
                <span className="shrink-0">{formatLength(item.plantSpacingCm, locale)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {area.kind === 'broadcast' && area.sowing.kind === 'mixture' && (
        <MixtureComposition mixture={area.sowing.mixture} format={format} />
      )}
      {area.mulch.length > 0 && <MulchOrder area={area} />}
    </div>
  );
}

function MixtureComposition({ mixture, format }: { mixture: SeedMixtureSnapshot; format: (value: number) => string }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <section>
      <h4 className="font-semibold">{t('workspace.mixtureComposition')}</h4>
      <ul className="mt-1 space-y-1">
        {mixture.components.map((item) => (
          <li key={cropSelectionKey(item.crop)} className="flex justify-between gap-2">
            <span className="min-w-0 break-words">{display.crop(item.crop)}</span>
            <span>{format(item.percentage)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function MulchOrder({ area }: { area: PlanArea }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <section>
      <h4 className="font-semibold">{t('mulch.layerOrder')}</h4>
      <ol className="mt-1 list-decimal space-y-1 pl-5">
        {area.mulch.map((layer) => (
          <li className="break-words" key={layer.id}>
            {display.material(layer.material)}
            <MulchLayerAmount area={area} layer={layer} />
          </li>
        ))}
      </ol>
    </section>
  );
}
