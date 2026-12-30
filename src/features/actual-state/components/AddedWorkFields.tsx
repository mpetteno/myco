import { activityTypeLabels, addedActivityTypes } from '@/domain/activities/activities';
import type { ActivityDetails } from '@/domain/activities/activities';
import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

import { WorkScopeField } from './WorkScopeField';

type Props = {
  details: ActivityDetails;
  beds: SavedGarden['beds'];
  /** What is wrong with the title, said under its field. */
  titleError: string | undefined;
  onChange: (change: Partial<ActivityDetails>) => void;
};

/** The title of work added without a draft, its type and its place. */
export function AddedWorkFields({ details, beds, titleError, onChange }: Props) {
  const { t } = useI18n();
  return (
    <>
      <TextField
        id="added-work-title"
        label={t('activity.title')}
        required
        maxLength={MAX_TITLE_LENGTH}
        value={details.title}
        error={titleError}
        onChange={(event) => onChange({ title: event.target.value })}
      />
      <SelectField
        id="added-work-type"
        label={t('activity.typeLabel')}
        value={details.activityType}
        values={addedActivityTypes}
        onChoose={(activityType) => onChange({ activityType })}
      >
        {addedActivityTypes.map((type) => (
          <option key={type} value={type}>
            {t(activityTypeLabels[type])}
          </option>
        ))}
      </SelectField>
      <WorkScopeField bedId={details.bedId} beds={beds} onChoose={(bedId) => onChange({ bedId })} />
    </>
  );
}
