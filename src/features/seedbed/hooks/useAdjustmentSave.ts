/*
 * Saves a correction of the recorded seedbed once its fields are valid, through useSave: a
 * second submit while one is saving is ignored, and the failure is kept and worded where it
 * shows. The save it is given keeps the request id, so a retry, even from the form opened
 * again, is recorded once.
 */

import { useState } from 'react';

import { activityTypeLabels } from '@/domain/activities/activities';
import { validActual } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedAdjustment } from '@/domain/seedbed/recordedSeedbed';
import type { SaveSeedbedAdjustment, SeedbedAdjustmentDetails } from '@/features/seedbed/types/seedbedAdjustment';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { parseDay } from '@/shared/units/days';

/** The form's fields as typed; `hasCrop` is false until a remaining crop is chosen. */
export type AdjustmentFields = {
  readonly kind: SeedbedAdjustment;
  readonly date: string;
  readonly cropKey: string;
  readonly count: string;
  readonly notes: string;
  readonly hasCrop: boolean;
};

/** The save in progress and its error, and the save itself. */
export type AdjustmentSave = {
  readonly error: string;
  readonly saving: boolean;
  /** Resolves true once saved and closed, false when the fields are invalid or the save failed. */
  readonly save: (fields: AdjustmentFields) => Promise<boolean>;
};

export function useAdjustmentSave(onSave: SaveSeedbedAdjustment, onClose: () => void): AdjustmentSave {
  const { t } = useI18n();
  const [invalid, setInvalid] = useState(false);
  const saving = useSave({ name: 'seedbed adjustment', save: (details: SeedbedAdjustmentDetails) => onSave(details) });

  async function save({ kind, date, cropKey, count, notes, hasCrop }: AdjustmentFields) {
    const quantity = Number(count);
    if (!hasCrop || !parseDay(date) || !validActual(quantity) || quantity <= 0) {
      saving.clear();
      setInvalid(true);
      return false;
    }
    setInvalid(false);
    const title = t(activityTypeLabels[kind]);
    const outcome = await saving.run({ kind, date, cropKey, count: quantity, title, notes });
    if (outcome.status !== 'saved') return false;
    onClose();
    return true;
  }

  const failure = saving.failure ? errorText(saving.failure, t) : '';
  return { error: invalid ? t('seedbed.checkQuantities') : failure, saving: saving.pending, save };
}
