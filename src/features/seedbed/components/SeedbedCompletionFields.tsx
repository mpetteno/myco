import type { SeedbedPlanLine, SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { seedbedLineKey } from '@/features/seedbed/utils/seedbedLineKey';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { keyedByText } from '@/shared/ui/listKeys';
import { NumberField } from '@/shared/ui/NumberField';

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
      {keyedByText(lines, seedbedLineKey).map(({ key, item: line }, index) => {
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
