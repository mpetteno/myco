import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import { DEFAULT_SUCCESSION_TURNS, turnShares } from '@/domain/layout/succession';
import type { Succession } from '@/domain/layout/succession';
import { SuccessionNumbers } from '@/features/catalogue/plants/components/SuccessionNumbers';
import { useCatalogueTurns } from '@/features/catalogue/plants/hooks/useCatalogueTurns';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { Hint } from '@/shared/ui/Hint';

type Props = {
  area: PatternRowArea;
  /** The plants the bed's drawing shows. */
  points: readonly PatternPoint[];
  onChange: (succession: Succession | undefined) => void;
};

/** Plants an area a part at a time: in how many turns, and how many days pass between them. */
export function SuccessionFields({ area, points, onChange }: Props) {
  const { t } = useI18n();
  const { succession } = area;
  const catalogue = useCatalogueTurns(true)(area);
  const shares = turnShares(points, area);
  const daysMissing = succession?.intervalDays === undefined && catalogue?.days === null;
  return (
    <div className="space-y-2">
      <CheckboxField
        id="planting-in-turns"
        label={t('editor.inTurns')}
        checked={!!succession}
        onChange={(event) =>
          onChange(event.target.checked ? { turns: catalogue?.turns ?? DEFAULT_SUCCESSION_TURNS } : undefined)
        }
      />
      {succession && (
        <>
          <SuccessionNumbers
            succession={succession}
            catalogue={catalogue}
            onChange={(next) => onChange({ ...next, turns: next.turns ?? 0 })}
          />
          {shares.turns > 0 && <p className="text-sm">{t('editor.successionPlants', shares)}</p>}
          <Hint>{t(daysMissing ? 'editor.successionDaysUnknown' : 'editor.successionHint')}</Hint>
        </>
      )}
    </div>
  );
}
