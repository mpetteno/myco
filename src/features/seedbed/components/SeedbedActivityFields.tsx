import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SeedbedPlanLine, SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { keyedByText } from '@/shared/ui/listKeys';
import { NumberField } from '@/shared/ui/NumberField';

/** A line is known by its crop and the areas it is for, never by its counts, which change while they are typed. */
const lineKey = (line: SeedbedPlanLine) =>
  JSON.stringify([plantSelectionKey(line.plant), ...line.sources.map((source) => [source.bedId, source.areaId])]);

export function SeedbedPlanPreview({ lines, type }: { lines: readonly SeedbedPlanLine[]; type: SeedbedPlanType }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  if (!lines.length)
    return <p className="text-sm">{t(type === 'transplant' ? 'seedbed.noTransplantPlan' : 'seedbed.empty')}</p>;
  return (
    <section aria-label={t('seedbed.plannedQuantities')} className="space-y-2">
      <h3 className="text-sm font-semibold">{t('seedbed.plannedQuantities')}</h3>
      <ul className="space-y-2 text-sm">
        {keyedByText(lines, lineKey).map(({ key, item: line }) => (
          <li key={key}>
            <strong>{display.plant(line.plant)}</strong> ·{' '}
            {t(type === 'transplant' ? 'seedbed.plannedTransplants' : 'seedbed.total', { count: line.planned })}
            {line.buffer > 0 && line.sources.length > 0 && (
              <span> · {t('seedbed.bufferCount', { count: line.buffer })}</span>
            )}
            {line.sources.length > 0 && (
              <ul className="pl-3">
                {line.sources.map((source) => (
                  <li key={JSON.stringify([source.bedId, source.areaId])}>
                    {t(type === 'seedbed_sowing' ? 'seedbed.sowingSourceArea' : 'seedbed.sourceArea', {
                      bed: source.bedName,
                      area: source.areaNumber,
                      count: source.count,
                    })}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export type ActualFields = Record<'actual' | 'lost' | 'discarded', string>;

export function SeedbedCompletionFields({
  lines,
  type,
  fields,
  onChange,
  positions = false,
}: {
  lines: readonly SeedbedPlanLine[];
  type: SeedbedPlanType;
  fields: readonly ActualFields[];
  onChange: (index: number, field: keyof ActualFields, value: string) => void;
  positions?: boolean;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <div className="space-y-4">
      {!positions && (
        <p className="text-sm">
          {t(type === 'transplant' ? 'seedbed.recordTransplantHelp' : 'seedbed.recordSowingHelp')}
        </p>
      )}
      {keyedByText(lines, lineKey).map(({ key, item: line }, index) => {
        const area = type === 'transplant' ? line.sources[0] : undefined;
        const name = display.plant(line.plant);
        return (
          <fieldset key={key} className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
            <legend className="px-1 text-sm font-semibold">{name}</legend>
            {!positions && (
              <p className="text-sm">
                {area
                  ? t('seedbed.sourceArea', { bed: area.bedName, area: area.areaNumber, count: area.count })
                  : t('seedbed.plannedSeeds', { count: line.planned })}
              </p>
            )}
            {!positions && (
              <NumberField
                id={`seedbed-actual-${index}`}
                label={t(type === 'transplant' ? 'seedbed.actualTransplanted' : 'seedbed.actualSown')}
                unit=""
                inputMode="numeric"
                min={0}
                step={1}
                max={MAX_MANUAL_SEEDS}
                required
                value={fields[index]?.actual ?? ''}
                onChange={(event) => onChange(index, 'actual', event.target.value)}
              />
            )}
            {type === 'transplant' && (
              <div className="grid grid-cols-2 gap-3">
                <NumberField
                  id={`seedbed-lost-${index}`}
                  label={t('seedbed.lost')}
                  unit=""
                  inputMode="numeric"
                  min={0}
                  step={1}
                  max={MAX_MANUAL_SEEDS}
                  value={fields[index]?.lost ?? ''}
                  onChange={(event) => onChange(index, 'lost', event.target.value)}
                />
                <NumberField
                  id={`seedbed-discarded-${index}`}
                  label={t('seedbed.discarded')}
                  unit=""
                  inputMode="numeric"
                  min={0}
                  step={1}
                  max={MAX_MANUAL_SEEDS}
                  value={fields[index]?.discarded ?? ''}
                  onChange={(event) => onChange(index, 'discarded', event.target.value)}
                />
              </div>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
