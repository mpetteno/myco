/*
 * The seedbed work a completed seedbed activity recorded. It is handed the events of the garden
 * the workspace shows; for another garden, as in the full calendar, it reads that garden's
 * seedbed through `useGardenSeedbed`.
 */

import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { SeedbedEventDetails } from '@/features/seedbed/components/SeedbedEventDetails';
import { useGardenSeedbed } from '@/features/seedbed/hooks/useGardenSeedbed';
import { useI18n } from '@/shared/i18n/I18nProvider';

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
        <p role="status">{t(events || !read.reading ? 'seedbed.recordedLoadFailed' : 'workspace.readingVersion')}</p>
      )}
    </div>
  );
}
