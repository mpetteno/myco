import { useState } from 'react';
import type { FormEvent } from 'react';

import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import type { ManualSowing, SeedbedCrop } from '@/domain/seedbed/seedbed';
import { CropCultivarFields } from '@/features/catalogue/plants/components/CropCultivarFields';
import { useSowingCatalogue } from '@/features/seedbed/hooks/useSowingCatalogue';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';
import { NumberField } from '@/shared/ui/NumberField';
import { StatusText } from '@/shared/ui/StatusText';

type Props = {
  group?: ManualSowing;
  groups: readonly ManualSowing[];
  disabled: boolean;
  /** Why the last save failed; shown once a save of this form has. */
  saveError: string;
  onCancel: () => void;
  /** Answers whether the sowing was saved. */
  onSave: (crop: SeedbedCrop, count: number) => Promise<boolean>;
};

export function ManualSowingForm({ group, groups, disabled, saveError, onCancel, onSave }: Props) {
  const { t } = useI18n();
  const { catalogue, retry } = useSowingCatalogue(group);
  const [crop, setCrop] = useState(group?.crop);
  const [count, setCount] = useState(group ? String(group.seeds) : '');
  const [dirty, setDirty] = useState(false);
  const [invalidCount, setInvalidCount] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [refused, setRefused] = useState(false);
  const selected = crop && groups.find((item) => cropSelectionKey(item.crop) === cropSelectionKey(crop));
  const form = useFormLeave({ dirty, submit, discard: onCancel });

  function choose(next: CropSnapshot) {
    const matching = groups.find((item) => cropSelectionKey(item.crop) === cropSelectionKey(next));
    setCrop(next);
    setCount(matching ? String(matching.seeds) : '');
    setDirty(true);
    setInvalidCount(false);
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (disabled || !crop) return false;
    const number = Number(count);
    if (!Number.isSafeInteger(number) || number < 1 || number > MAX_MANUAL_SEEDS) {
      setInvalidCount(true);
      return false;
    }
    return save(crop, number);
  }

  async function save(sown: SeedbedCrop, seeds: number) {
    setRefused(false);
    const saved = await onSave(sown, seeds);
    setRefused(!saved);
    return saved;
  }

  return (
    <>
      <form ref={form} onSubmit={submit} className="space-y-4">
        {!group &&
          (catalogue ? (
            <CropCultivarFields catalogue={catalogue} crop={crop} onCrop={choose} idPrefix="seedbed" />
          ) : (
            <CatalogueStatus failed={catalogue === null} retry={retry} />
          ))}
        {crop && (
          <>
            <NumberField
              id="seedbed-manual-quantity"
              label={t('seedbed.manualSeeds')}
              unit=""
              inputMode="numeric"
              min={1}
              max={MAX_MANUAL_SEEDS}
              step={1}
              required
              value={count}
              disabled={disabled}
              onChange={(event) => {
                setCount(event.target.value);
                setDirty(true);
                setInvalidCount(false);
              }}
            />
            <div data-phone-form-actions className="space-y-2">
              {invalidCount && <StatusText alert>{t('seedbed.countInvalid')}</StatusText>}
              <StatusText alert>{refused ? saveError : ''}</StatusText>
              <Button type="submit" disabled={disabled}>
                {t('catalogue.save')}
              </Button>
            </div>
            {selected && (
              <Button type="button" variant="secondary" disabled={disabled} onClick={() => setRemoving(true)}>
                {t('seedbed.removeManual')}
              </Button>
            )}
          </>
        )}
      </form>
      {removing && crop && (
        <ConfirmSheet
          title={t('seedbed.removeManual')}
          actionLabel={t('seedbed.removeManual')}
          busyLabel={t('seedbed.removing')}
          onCancel={() => setRemoving(false)}
          onConfirm={async () => {
            // A saved removal closes the form too; after a refused one the form is still there.
            await save(crop, 0);
            setRemoving(false);
          }}
        >
          <p>{t('seedbed.confirmRemoveManual')}</p>
        </ConfirmSheet>
      )}
    </>
  );
}

// The catalogue is loading, or its load failed and can be tried again.
function CatalogueStatus({ failed, retry }: { failed: boolean; retry: () => void }) {
  const { t } = useI18n();
  if (!failed) return <StatusText>{t('catalogue.loadingReference')}</StatusText>;
  return (
    <>
      <StatusText alert>{t('seedbed.catalogueFailed')}</StatusText>
      <Button type="button" variant="secondary" onClick={retry}>
        {t('common.retry')}
      </Button>
    </>
  );
}
