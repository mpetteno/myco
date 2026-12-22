import type { DraftActivity } from '@/domain/activities/draftActivities';
import { usePlannerActions } from '@/features/planning/hooks/plannerContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';
import { FIRST_DAY, LAST_DAY } from '@/shared/units/days';

/** For a green manure cut: the day the crop after it goes in. Nothing for any other row. */
export function DraftRowNextCrop({ row }: { row: DraftActivity }) {
  const { t } = useI18n();
  const { changeRow } = usePlannerActions();
  const cut = row.greenManureCut;
  if (!cut) return null;
  return (
    <label className="block text-sm">
      {t('greenManure.nextCrop')}
      <input
        type="date"
        min={FIRST_DAY}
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
