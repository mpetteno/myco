import { MAX_SUCCESSION_DAYS, MAX_SUCCESSION_TURNS, MIN_SUCCESSION_TURNS } from '@/domain/catalogue/referenceTables';
import { successionProblems } from '@/domain/layout/planFieldProblems';
import { withTurnsTurned } from '@/domain/layout/succession';
import type { Succession } from '@/domain/layout/succession';
import type { CatalogueTurns } from '@/features/catalogue/plants/hooks/useCatalogueTurns';
import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';

type Props = {
  /** Without its turns, each area starts with those of its crop. */
  succession: Partial<Succession>;
  /** What an empty field stands for, where the catalogue has it. */
  catalogue: Partial<CatalogueTurns> | undefined;
  onChange: (succession: Partial<Succession>) => void;
};

/** In how many turns an area, or several, is planted, the days between them, and which way they go. */
export function SuccessionNumbers({ succession, catalogue, onChange }: Props) {
  const { t } = useI18n();
  const { turns, intervalDays, ...others } = succession;
  const problems = successionProblems(succession);
  const reason = (field: 'successionTurns' | 'successionDays') => {
    const problem = problems.find((item) => item.field === field);
    return problem && messageText(t, problem.error);
  };
  return (
    <>
      <LiveNumberField
        id="planting-turns"
        label={t('editor.successionTurns')}
        unit=""
        inputMode="numeric"
        min={MIN_SUCCESSION_TURNS}
        max={MAX_SUCCESSION_TURNS}
        step={1}
        placeholder={catalogue?.turns ? String(catalogue.turns) : undefined}
        value={turns || ''}
        error={reason('successionTurns')}
        onChange={({ target }) => onChange({ ...others, ...typed('turns', target.value), ...given(intervalDays) })}
      />
      <LiveNumberField
        id="planting-turn-days"
        label={t('editor.successionDays')}
        unit={t('editor.days')}
        inputMode="numeric"
        min={1}
        max={MAX_SUCCESSION_DAYS}
        step={1}
        placeholder={catalogue?.days ? String(catalogue.days) : undefined}
        value={intervalDays ?? ''}
        error={reason('successionDays')}
        onChange={({ target }) =>
          onChange({ ...others, ...(turns === undefined ? {} : { turns }), ...typed('intervalDays', target.value) })
        }
      />
      <Button type="button" variant="secondary" onClick={() => onChange(withTurnsTurned(succession))}>
        {t('editor.turnTurns')}
      </Button>
    </>
  );
}

const given = (intervalDays: number | undefined) => (intervalDays === undefined ? {} : { intervalDays });

// The number typed in a field, or nothing while it is empty.
const typed = (field: 'turns' | 'intervalDays', value: string): Partial<Succession> =>
  value === '' ? {} : { [field]: Number(value) };
