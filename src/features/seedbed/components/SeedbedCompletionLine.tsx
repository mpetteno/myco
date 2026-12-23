import type { ChangeEvent } from 'react';

import type { SeedbedLine, SeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { ActualFields } from '@/features/seedbed/types/recordedSeedbedLoad';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { NumberField } from '@/shared/ui/NumberField';

type Props = {
  line: SeedbedLine;
  type: SeedbedActivityType;
  /** The line's place in the plan, which names its fields. */
  index: number;
  fields: ActualFields | undefined;
  onChange: (field: keyof ActualFields, value: string) => void;
  /** Whether the person is placing the plants, not counting them. */
  positions: boolean;
};

type PlantCountProps = {
  id: string;
  label: string;
  value: string;
  required?: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
};

/** One crop of a finished sowing or transplant: what was planned, and what was done, lost and discarded. */
export function SeedbedCompletionLine({ line, type, index, fields, onChange, positions }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const area = type === 'transplant' ? line.sources[0] : undefined;
  return (
    <fieldset className="space-y-2 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <legend className="px-1 text-sm font-semibold">{display.crop(line.crop)}</legend>
      {!positions && (
        <p className="text-sm">
          {area
            ? t('seedbed.sourceArea', { bed: area.bedName, area: area.areaNumber, count: area.count })
            : t('seedbed.plannedSeeds', { count: line.planned })}
        </p>
      )}
      {!positions && (
        <PlantCountField
          id={`seedbed-actual-${index}`}
          label={t(type === 'transplant' ? 'seedbed.actualTransplanted' : 'seedbed.actualSown')}
          required
          value={fields?.actual ?? ''}
          onChange={(event) => onChange('actual', event.target.value)}
        />
      )}
      {type === 'transplant' && (
        <div className="grid grid-cols-2 gap-3">
          <PlantCountField
            id={`seedbed-lost-${index}`}
            label={t('seedbed.lost')}
            value={fields?.lost ?? ''}
            onChange={(event) => onChange('lost', event.target.value)}
          />
          <PlantCountField
            id={`seedbed-discarded-${index}`}
            label={t('seedbed.discarded')}
            value={fields?.discarded ?? ''}
            onChange={(event) => onChange('discarded', event.target.value)}
          />
        </div>
      )}
    </fieldset>
  );
}

// A count of plants: a whole number up to the most a seedbed holds.
function PlantCountField(props: PlantCountProps) {
  return <NumberField {...props} unit="" inputMode="numeric" min={0} step={1} max={MAX_MANUAL_SEEDS} />;
}
