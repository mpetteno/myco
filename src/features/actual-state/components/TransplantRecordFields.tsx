import type { TransplantArea, TransplantBatch } from '@/domain/activities/transplantPositions';
import { validActual } from '@/domain/seedbed/recordedSeedbed';
import type { TransplantRecording } from '@/features/actual-state/hooks/useTransplantRecording';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';

type Props = {
  batch: TransplantBatch;
  layout: TransplantArea;
  recording: TransplantRecording;
};

/** The positions a transplant actually filled, and how many of its plants were home-grown. */
export function TransplantRecordFields({ batch, layout, recording }: Props) {
  const { t } = useI18n();
  const { positions, sourceSplit, homeGrownText, homeGrown } = recording;
  return (
    <>
      <p className="text-sm">{t('timeline.transplantRemainingHelp')}</p>
      <TransplantPositionPicker
        layout={layout}
        selected={positions}
        selectable={batch.positions}
        onChange={(next) => recording.choosePositions(next)}
        recording
      />
      {sourceSplit && (
        <div className="space-y-2">
          <label className="block text-sm">
            {t('timeline.actualHomeGrown')}
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              max={positions.length}
              required
              className={plainInput}
              value={homeGrownText}
              onChange={(event) => recording.typeHomeGrown(event.target.value)}
            />
          </label>
          {validActual(homeGrown) && homeGrown <= positions.length && (
            <p className="text-sm">{t('timeline.actualPurchasedCount', { count: positions.length - homeGrown })}</p>
          )}
        </div>
      )}
    </>
  );
}
