import { useState, useEffect } from 'react';

import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { loadRecordedSeedbed } from '@/features/seedbed/api/recordedSeedbedRepository';
import { SeedbedEventDetails } from '@/features/seedbed/components/RecordedSeedbedView';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function SeedbedRecordPreview({
  gardenId,
  taskId,
  events,
}: {
  gardenId: string;
  taskId: string;
  events?: readonly SeedbedEvent[];
}) {
  const { t } = useI18n();
  const [loaded, setLoaded] = useState<readonly SeedbedEvent[] | null>();
  const event = (events ?? loaded)?.find((item) => item.taskId === taskId);
  useEffect(() => {
    if (events) return;
    let active = true;
    void loadRecordedSeedbed(gardenId).then(
      (value) => {
        if (active) setLoaded(value);
      },
      () => {
        if (active) setLoaded(null);
      },
    );
    return () => {
      active = false;
    };
  }, [gardenId, events]);
  return (
    <div className="min-h-0 overflow-y-auto p-4">
      {event ? (
        <SeedbedEventDetails event={event} />
      ) : (
        <p role="status">
          {t(events || loaded !== undefined ? 'seedbed.recordedLoadFailed' : 'workspace.readingVersion')}
        </p>
      )}
    </div>
  );
}
