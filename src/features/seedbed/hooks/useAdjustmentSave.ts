/*
 * Saves a correction of the recorded seedbed once its fields are valid. A retry of the same
 * details keeps its request id, so the server records it once; a second submit while one is
 * saving is ignored.
 */

import { useRef, useState } from 'react';

import { activityTypeLabels } from '@/domain/activities/workModel';
import { parseDay } from '@/domain/records/gardenHistory';
import { validActual } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedAdjustment } from '@/domain/seedbed/recordedSeedbed';
import { timelineError } from '@/features/actual-state/api/timelineErrors';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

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
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const request = useRef<{ payload: string; id: string }>(null);
  const inFlight = useRef(false);

  async function save({ kind, date, cropKey, count, notes, hasCrop }: AdjustmentFields) {
    if (inFlight.current) return false;
    const quantity = Number(count);
    if (!hasCrop || !parseDay(date) || !validActual(quantity) || quantity <= 0) {
      setError(t('seedbed.checkQuantities'));
      return false;
    }
    const title = t(activityTypeLabels[kind]);
    const details = { kind, date, cropKey, count: quantity, title, notes };
    const payload = JSON.stringify(details);
    if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() };
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      await onSave(request.current.id, details);
      onClose();
      return true;
    } catch (problem) {
      const failure = timelineError(problem);
      setError(storageErrorText(failure, t));
      return false;
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return { error, saving, save };
}
