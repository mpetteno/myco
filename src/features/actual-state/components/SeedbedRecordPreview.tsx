/*
 * The seedbed work a completed seedbed activity recorded. It is handed the events of the garden
 * the workspace shows; for another garden, as in the full calendar, it reads that garden's
 * seedbed through `useGardenSeedbed`.
 */

import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { SeedbedEventDetails } from '@/features/seedbed/components/SeedbedEventDetails';
import { useGardenSeedbed } from '@/features/seedbed/hooks/useGardenSeedbed';
import type { GardenSeedbed } from '@/features/seedbed/hooks/useGardenSeedbed';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { StatusText } from '@/shared/ui/StatusText';

export function SeedbedRecordPreview({
  gardenId,
  activityId,
  events,
}: {
  gardenId: string;
  activityId: string;
  events?: readonly SeedbedEvent[];
}) {
  const { t } = useI18n();
  const read = useGardenSeedbed(gardenId, !events);
  const event = (events ?? read.events)?.find((item) => item.activityId === activityId);
  return (
    <div className="min-h-0 overflow-y-auto p-4">
      {event ? (
        <SeedbedEventDetails event={event} />
      ) : (
        <StatusText alert={read.failed && !read.reading}>{t(missingText(read))}</StatusText>
      )}
    </div>
  );
}

// Why no event shows: the seedbed is being read, could not be, or was and has none of this activity.
function missingText({ reading, failed }: GardenSeedbed): TranslationKey {
  if (reading) return 'seedbed.loadingRecorded';
  return failed ? 'seedbed.recordedLoadFailed' : 'seedbed.recordGone';
}
