import { useState } from 'react';
import type { FormEvent } from 'react';

import { plantSelectionKey, snapshotPlant } from '@/domain/layout/plantingPlan';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import type { ManualSowing, SeedbedPlant } from '@/domain/seedbed/seedbed';
import { CropCultivarFields } from '@/features/layout-editor/planting/components/CropCultivarFields';
import { useSowingCatalogue } from '@/features/seedbed/hooks/useSowingCatalogue';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { NumberField } from '@/shared/ui/NumberField';
import { StatusText } from '@/shared/ui/StatusText';

type Props = {
  group?: ManualSowing;
  groups: readonly ManualSowing[];
  disabled: boolean;
  onCancel: () => void;
  /** Answers whether the sowing was saved. */
  onSave: (plant: SeedbedPlant, count: number) => Promise<boolean>;
};

export function ManualSowingForm({ group, groups, disabled, onCancel, onSave }: Props) {
  const { t } = useI18n();
  const { catalogue, retry } = useSowingCatalogue(group);
  const [plant, setPlant] = useState(group?.crop);
  const [count, setCount] = useState(group ? String(group.seeds) : '');
  const [dirty, setDirty] = useState(false);
  const [invalidCount, setInvalidCount] = useState(false);
  const selected = plant && groups.find((item) => plantSelectionKey(item.crop) === plantSelectionKey(plant));
  const form = useFormLeave({ dirty, submit, discard: onCancel });

  function choose(key: string) {
    if (!catalogue) return;
    const cultivar = key.startsWith('cultivar:')
      ? catalogue.cultivars?.find((item) => item.id === key.slice(9))
      : undefined;
    const crop = catalogue.plants.find((item) => item.id === (cultivar?.cropId ?? key));
    if (!crop) return;
    const next = snapshotPlant(crop, catalogue, cultivar);
    const matching = groups.find((item) => plantSelectionKey(item.crop) === plantSelectionKey(next));
    setPlant(next);
    setCount(matching ? String(matching.seeds) : '');
    setDirty(true);
    setInvalidCount(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || !plant) return false;
    const number = Number(count);
    if (!Number.isSafeInteger(number) || number < 1 || number > MAX_MANUAL_SEEDS) {
      setInvalidCount(true);
      return false;
    }
    return onSave(plant, number);
  }

  return (
    <form ref={form} onSubmit={submit} className="space-y-4">
      {!group &&
        (catalogue ? (
          <CropCultivarFields catalogue={catalogue} crop={plant} onPlant={choose} idPrefix="seedbed" />
        ) : (
          <CatalogueStatus failed={catalogue === null} retry={retry} />
        ))}
      {plant && (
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
            <Button type="submit" disabled={disabled}>
              {t('catalogue.save')}
            </Button>
          </div>
          {selected && (
            <Button type="button" variant="secondary" disabled={disabled} onClick={() => onSave(plant, 0)}>
              {t('seedbed.removeManual')}
            </Button>
          )}
        </>
      )}
    </form>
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
        {t('translation.retry')}
      </Button>
    </>
  );
}
