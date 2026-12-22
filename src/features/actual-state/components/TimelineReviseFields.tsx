import type { TaskDetails } from '@/domain/activities/workModel';
import { activityTypeLabels } from '@/domain/activities/workModel';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import { TaskWorkFields } from '@/features/planning/components/work/TaskWorkFields';
import { SeedbedLinesPreview } from '@/features/seedbed/components/SeedbedLinesPreview';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Select } from '@/shared/ui/Select';

type Props = {
  details: TaskDetails;
  /** The activity types the work may change to; one when it cannot change. */
  types: readonly TaskDetails['activityType'][];
  seedbedLines: readonly SeedbedLine[];
  pending: boolean;
  onDetails: (details: TaskDetails) => void;
  /** Writes the work again from the garden. */
  onGenerate: () => void;
};

/** The type and the work of a planned activity being rescheduled. */
export function TimelineReviseFields({ details, types, seedbedLines, pending, onDetails, onGenerate }: Props) {
  const { t } = useI18n();
  const seedbedType = isSeedbedActivityType(details.activityType) ? details.activityType : undefined;
  return (
    <>
      <label className="block text-sm">
        {t('timeline.type')}
        <Select
          className="mt-1 block w-full"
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
        </Select>
      </label>
      {seedbedType ? (
        <SeedbedLinesPreview lines={seedbedLines} type={seedbedType} />
      ) : (
        <TaskWorkFields
          pending={pending}
          work={{ workRecap: details.workRecap ?? '', workItems: details.workItems ?? [] }}
          onChange={(work) => onDetails({ ...details, ...work })}
          onGenerate={onGenerate}
        />
      )}
    </>
  );
}
