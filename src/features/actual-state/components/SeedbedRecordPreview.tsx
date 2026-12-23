/*
 * The seedbed work a completed seedbed activity recorded. It is handed the events of the garden
 * the workspace shows; for another garden, as in the full calendar, it reads that garden's
 * seedbed through `useGardenSeedbed`.
 */

import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { SeedbedEventDetails } from '@/features/seedbed/components/SeedbedEventDetails';
import { useGardenSeedbed } from '@/features/seedbed/hooks/useGardenSeedbed';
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
  const loaded = events ?? read.events;
  const event = loaded?.find((item) => item.activityId === activityId);
  return (
    <div className="min-h-0 overflow-y-auto p-4">
      {event ? (
        <SeedbedEventDetails event={event} />
      ) : (
        <StatusText alert={!loaded && !read.reading}>{t(missingText(!!loaded, read.reading))}</StatusText>
      )}
    </div>
  );
}

// Why no event shows: the seedbed was read and has none of this activity, is being read, or could not be.
function missingText(loaded: boolean, reading: boolean): TranslationKey {
  if (loaded) return 'seedbed.recordGone';
  return reading ? 'seedbed.loadingRecorded' : 'seedbed.recordedLoadFailed';
}
