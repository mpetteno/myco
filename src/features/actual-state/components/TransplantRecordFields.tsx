import { useId } from 'react';

import type { TransplantArea, TransplantBatch } from '@/domain/activities/transplantPositions';
import { validActual } from '@/domain/seedbed/recordedSeedbed';
import type { TransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { NumberField } from '@/shared/ui/NumberField';

type Props = {
  batch: TransplantBatch;
  layout: TransplantArea;
  recording: TransplantRecording;
  /** What is wrong with the number of home-grown plants, said under its field. */
  error: string | undefined;
};

/** The positions a transplant actually filled, and how many of its plants were home-grown. */
export function TransplantRecordFields({ batch, layout, recording, error }: Props) {
  const { t } = useI18n();
  const id = useId();
  const { positions, homeGrownText, homeGrown } = recording;
  return (
    <>
      <p className="text-sm">{t('activity.transplantRemainingHelp')}</p>
      <TransplantPositionPicker
        layout={layout}
        selected={positions}
        selectable={batch.positions}
        onChange={(next) => recording.choosePositions(next)}
        recording
      />
      <div className="space-y-2">
        <NumberField
          id={`${id}-home-grown`}
          label={t('activity.homeGrownTransplanted')}
          unit=""
          inputMode="numeric"
          min={0}
          step={1}
          max={positions.length}
          required
          value={homeGrownText}
          error={error}
          onChange={(event) => recording.typeHomeGrown(event.target.value)}
        />
        {validActual(homeGrown) && homeGrown <= positions.length && (
          <p className="text-sm">{t('activity.purchasedTransplanted', { count: positions.length - homeGrown })}</p>
        )}
      </div>
    </>
  );
}
