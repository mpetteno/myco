import { useState } from 'react';
import type { ReactNode } from 'react';

import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { RecordedSeedbedLoad, SeedbedCropSelection } from '@/features/seedbed/types/recordedSeedbedLoad';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';
import { formatDay } from '@/shared/units/days';

import { AdjustmentForm } from './AdjustmentForm';
import { RecordedSeedbedCrops } from './RecordedSeedbedCrops';

type Props = {
  gardenId: string;
  day: string;
  seedbedLoad: RecordedSeedbedLoad;
  selectedActivityId?: string;
  disabled: boolean;
  onAdjust: SaveSeedbedAdjustment;
  cropSelection?: SeedbedCropSelection;
  noteActions?: ReactNode;
};

export function RecordedSeedbed({
  gardenId,
  day,
  seedbedLoad: record,
  selectedActivityId,
  disabled,
  onAdjust,
  cropSelection,
  noteActions,
}: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [adjusting, setAdjusting] = useState(false);
  const { events, error } = record;
  const remainingCrops = remainingInSeedbed(events ?? [], day).sort((a, b) =>
    display.crop(a.crop).localeCompare(display.crop(b.crop), locale),
  );
  const selected = events?.find((event) => event.activityId === selectedActivityId);
  return (
    <section aria-label={t('seedbed.recorded')} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">
            {t('seedbed.recorded')} · {formatDay(day, locale)}
          </h2>
          {!!remainingCrops.length && (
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
          <RecordedSeedbedCrops
            groups={remainingCrops}
            selected={selected}
            disabled={disabled}
            cropSelection={cropSelection}
          />
        )}
      </div>
      {adjusting && events && (
        <AdjustmentForm
          gardenId={gardenId}
          events={events}
          initialDay={day}
          onClose={() => setAdjusting(false)}
          onSave={onAdjust}
        />
      )}
    </section>
  );
}

// The record is still loading, or its load failed and can be tried again.
function RecordStatus({ error, onRefresh }: Omit<RecordedSeedbedLoad, 'events'>) {
  const { t } = useI18n();
  if (!error) return <StatusText>{t('seedbed.loadingRecorded')}</StatusText>;
  return (
    <div className="space-y-2">
      <StatusText alert>{error}</StatusText>
      <Button variant="secondary" onClick={onRefresh}>
        {t('common.retry')}
      </Button>
    </div>
  );
}
