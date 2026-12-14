import { useState } from 'react';
import type { ReactNode } from 'react';

import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { RecordedSeedbedLoad, SeedbedCropSelection } from '@/features/seedbed/types/recordedSeedbed';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { AdjustmentForm } from './AdjustmentForm';
import { RecordedSeedbedCrops } from './RecordedSeedbedCrops';

type Props = {
  day: string;
  record: RecordedSeedbedLoad;
  selectedTaskId?: string;
  disabled: boolean;
  onAdjust: SaveSeedbedAdjustment;
  cropSelection?: SeedbedCropSelection;
  noteActions?: ReactNode;
};

export function RecordedSeedbed({
  day,
  record,
  selectedTaskId,
  disabled,
  onAdjust,
  cropSelection,
  noteActions,
}: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [adjusting, setAdjusting] = useState(false);
  const { events, error } = record;
  const groups = remainingInSeedbed(events ?? [], day).sort((a, b) =>
    display.plant(a.plant).localeCompare(display.plant(b.plant), locale),
  );
  const selected = events?.find((event) => event.taskId === selectedTaskId);
  return (
    <section
      data-recorded-seedbed
      aria-label={t('seedbed.recorded')}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">
            {t('seedbed.recorded')} · {day}
          </h2>
          {!!groups.length && (
            <div>
              <Button disabled={disabled || !!error} onClick={() => setAdjusting(true)}>
                {t('seedbed.recordAdjustment')}
              </Button>
            </div>
          )}
        </div>
        {noteActions}
        {error || !events ? (
          <RecordStatus error={error} onRefresh={record.onRefresh} />
        ) : (
          <RecordedSeedbedCrops groups={groups} selected={selected} disabled={disabled} cropSelection={cropSelection} />
        )}
      </div>
      {adjusting && events && (
        <AdjustmentForm events={events} initialDay={day} onClose={() => setAdjusting(false)} onSave={onAdjust} />
      )}
    </section>
  );
}

// The record is still loading, or its load failed and can be tried again.
function RecordStatus({ error, onRefresh }: Omit<RecordedSeedbedLoad, 'events'>) {
  const { t } = useI18n();
  if (!error) return <p role="status">{t('workspace.readingVersion')}</p>;
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm">
        {error}
      </p>
      <Button variant="secondary" onClick={onRefresh}>
        {t('translation.retry')}
      </Button>
    </div>
  );
}
