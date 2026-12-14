import type { PlannerRow } from '@/domain/activities/plannerRows';
import { LAST_DAY } from '@/domain/calendar/days';
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';

/** For a green manure cut: the day the crop after it goes in. Nothing for any other row. */
export function DraftRowNextCrop({ row }: { row: PlannerRow }) {
  const { t } = useI18n();
  const { changeRow } = usePlanner();
  const cut = row.greenManureCut;
  if (!cut) return null;
  return (
    <label className="block text-sm">
      {t('greenManure.nextCrop')}
      <input
        type="date"
        min="0001-01-01"
        max={LAST_DAY}
        className={plainInput}
        value={cut.nextCropDate ?? ''}
        onChange={(event) =>
          changeRow(row.id, { greenManureCut: { ...cut, nextCropDate: event.target.value || undefined } })
        }
      />
    </label>
  );
}
