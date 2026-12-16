/*
 * The mulch material form while it is open: the fields as edited and the save. The default
 * depth counts only for a material estimated in bulk. See docs/mulch.md, "Quantity estimates".
 */

import { useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import { validateMulchDetails, validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
import type { MulchDetails, MulchEstimateMode, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { mulchEstimateSettings } from '@/domain/layout/mulchEstimate';
import { mulchCatalogueError } from '@/features/catalogue/mulch-materials/api/mulchCatalogueErrors';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';

export type MulchFields = {
  readonly categoryId: string;
  readonly name: string;
  readonly notes: string;
  readonly estimateMode: MulchEstimateMode;
  /** The default depth in centimetres, as typed. */
  readonly depth: string;
};

export type MulchTypeFormOptions = {
  readonly current: MulchType | undefined;
  /** The category a new material starts in. */
  readonly defaultCategoryId: string;
  readonly readOnly: boolean;
  readonly onSave: (details: MulchDetails) => Promise<void>;
  readonly onCancel: () => void;
};

export type MulchTypeFormState = {
  readonly fields: MulchFields;
  readonly change: (values: Partial<MulchFields>) => void;
  readonly pending: boolean;
  readonly error: string;
  readonly message: string;
  readonly form: RefObject<HTMLFormElement | null>;
  readonly submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean | undefined>;
};

/** The edited mulch material and its save. */
export function useMulchTypeForm({
  current,
  defaultCategoryId,
  readOnly,
  onSave,
  onCancel,
}: MulchTypeFormOptions): MulchTypeFormState {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const [fields, setFields] = useState(() => initialFields(current, defaultCategoryId));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const key = fieldsKey(fields);
  const [originalFields, setOriginalFields] = useState(key);
  const form = useFormLeave({ dirty: !readOnly && key !== originalFields, pending, submit, discard: onCancel });
  // A change, or a new save, drops the saved message.
  function change(values: Partial<MulchFields>) {
    setMessage('');
    setFields((previous) => ({ ...previous, ...values }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || readOnly) return;
    const { name, notes, categoryId, estimateMode, depth } = fields;
    const defaultDepthCm = estimateMode === 'bulk' && depth !== '' ? Number(depth) : undefined;
    const details = {
      name,
      notes,
      categoryId,
      estimateMode,
      defaultDepthCm,
    };
    const problem =
      defaultDepthCm !== undefined && !validMulchMeasurement(defaultDepthCm)
        ? t('mulch.invalidDepth')
        : validateMulchDetails(details, t);
    if (problem) {
      setError(problem);
      return;
    }
    busy.current = true;
    setPending(true);
    setError('');
    setMessage('');
    try {
      await onSave(details);
      setOriginalFields(key);
      setMessage(t('translation.catalogueSaved'));
      return true;
    } catch (problem) {
      setError(storageErrorText(mulchCatalogueError(problem), t));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return { fields, change, pending, error, message, form, submit };
}

function initialFields(current: MulchType | undefined, defaultCategoryId: string): MulchFields {
  const settings = current && mulchEstimateSettings(current);
  return {
    categoryId: current?.categoryId ?? defaultCategoryId,
    name: current?.name ?? '',
    notes: current?.notes ?? '',
    estimateMode: settings?.estimateMode ?? 'bulk',
    depth: settings?.defaultDepthCm?.toString() ?? '',
  };
}

// What the form compares to tell whether it has unsaved changes; the depth counts only in bulk.
function fieldsKey({ name, notes, categoryId, estimateMode, depth }: MulchFields): string {
  return JSON.stringify([name, notes, categoryId, estimateMode, estimateMode === 'bulk' ? depth : '']);
}
