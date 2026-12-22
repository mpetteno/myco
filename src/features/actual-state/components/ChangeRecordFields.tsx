import type { ActivityDetails } from '@/domain/activities/activities';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { DialogAction } from '@/features/actual-state/types/gardenChange';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';
import { Select } from '@/shared/ui/Select';
import { FIRST_DAY } from '@/shared/units/days';

type Props = {
  action: DialogAction;
  details: ActivityDetails;
  beds: SavedGarden['beds'];
  /** Whether the title is fixed, as for a planned activity recorded as done. */
  titleReadOnly: boolean;
  /** The last day the date may be. */
  latestDay: string;
  /** Whether the work is recorded for a bed or the whole garden chosen here. */
  chooseScope: boolean;
  onDetails: (details: ActivityDetails) => void;
};

/** The title, date, notes and bed of the work, as far as the action changes them. */
export function ChangeRecordFields({
  action,
  details,
  beds,
  titleReadOnly,
  latestDay,
  chooseScope: scopeChoosable,
  onDetails,
}: Props) {
  const { t } = useI18n();
  return (
    <>
      {!['cancel', 'remove', 'deleteRecord'].includes(action) && (
        <label className="block text-sm">
          {t(action === 'copy' || action === 'rename' ? 'timeline.name' : 'timeline.title')}
          <input
            className={plainInput}
            readOnly={titleReadOnly}
            required
            maxLength={MAX_TITLE_LENGTH}
            value={details.title}
            onChange={(e) => onDetails({ ...details, title: e.target.value })}
          />
        </label>
      )}
      {!['copy', 'rename', 'cancel', 'remove', 'deleteRecord'].includes(action) && (
        <>
          <label className="block text-sm">
            {t('timeline.date')}
            <input
              type="date"
              required
              min={FIRST_DAY}
              max={latestDay}
              className={plainInput}
              value={details.plannedDate}
              onChange={(e) => onDetails({ ...details, plannedDate: e.target.value })}
            />
          </label>
          <label className="block text-sm">
            {t('timeline.notes')}
            <textarea
              className={plainInput}
              maxLength={MAX_NOTES_LENGTH}
              rows={3}
              value={details.notes}
              onChange={(e) => onDetails({ ...details, notes: e.target.value })}
            />
          </label>
        </>
      )}
      {scopeChoosable && (
        <label className="block text-sm">
          {t('timeline.scope')}
          <Select
            className="mt-1 block w-full"
            value={details.bedId}
            onChange={(e) => onDetails({ ...details, bedId: e.target.value })}
          >
            {details.bedId && !beds.some((bed) => bed.id === details.bedId) && (
              <option value={details.bedId} disabled>
                {t('workspace.choosePlanScope')}
              </option>
            )}
            <option value="">{t('timeline.whole')}</option>
            {beds.map((bed) => (
              <option value={bed.id} key={bed.id}>
                {bed.name}
              </option>
            ))}
          </Select>
        </label>
      )}
    </>
  );
}
