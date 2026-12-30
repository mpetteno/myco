import { useId } from 'react';

import type { ActivityDetails } from '@/domain/activities/activities';
import { activityTypeLabels } from '@/domain/activities/activities';
import { writtenWork } from '@/domain/activities/activityWork';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import { ActivityWorkFields } from '@/features/planning/components/work/ActivityWorkFields';
import { SeedbedLinesPreview } from '@/features/seedbed/components/SeedbedLinesPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  details: ActivityDetails;
  /** The activity types the work may change to; one when it cannot change. */
  types: readonly ActivityDetails['activityType'][];
  seedbedLines: readonly SeedbedLine[];
  pending: boolean;
  onDetails: (details: ActivityDetails) => void;
  /** Writes the work again from the garden, for work of a plan. */
  onGenerate?: () => void;
};

/** The type and the work of a planned activity being rescheduled. */
export function ChangeReviseFields({ details, types, seedbedLines, pending, onDetails, onGenerate }: Props) {
  const { t } = useI18n();
  const id = useId();
  const seedbedType = isSeedbedActivityType(details.activityType) ? details.activityType : undefined;
  return (
    <>
      <SelectField
        id={id}
        label={t('activity.typeLabel')}
        value={details.activityType}
        disabled={types.length === 1}
        values={types}
        onChoose={(activityType) => {
          onDetails({
            ...details,
            activityType,
            bedId: activityType === 'seedbed_sowing' ? '' : details.bedId,
            ...(isSeedbedActivityType(activityType) ? { workRecap: '', workItems: [] } : {}),
          });
        }}
      >
        {types.map((type) => (
          <option key={type} value={type}>
            {t(activityTypeLabels[type])}
          </option>
        ))}
      </SelectField>
      {seedbedType ? (
        <SeedbedLinesPreview lines={seedbedLines} type={seedbedType} />
      ) : (
        <ActivityWorkFields
          busy={pending}
          work={writtenWork(details)}
          onChange={(work) => onDetails({ ...details, ...work })}
          onGenerate={onGenerate}
        />
      )}
    </>
  );
}
