import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import { plantSelectionKey, snapshotPlant } from '@/domain/layout/plantingPlan';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import type { SeedbedGroup, SeedbedPlant } from '@/domain/seedbed/seedbed';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { CropCultivarFields } from '@/features/layout-editor/planting/components/CropCultivarFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { NumberField } from '@/shared/ui/NumberField';

type Props = {
  userId: string;
  group?: SeedbedGroup;
  groups: readonly SeedbedGroup[];
  disabled: boolean;
  onCancel: () => void;
  onSave: (plant: SeedbedPlant, count: number) => void;
};

export function ManualSowingForm({ userId, group, groups, disabled, onCancel, onSave }: Props) {
  const { t } = useI18n();
  const [plant, setPlant] = useState(group?.plant);
  const [count, setCount] = useState(group?.manual ? String(group.manual) : '');
  const [catalogue, setCatalogue] = useState<Catalogue | null>();
  const [retry, setRetry] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [invalidCount, setInvalidCount] = useState(false);
  const selected = plant && groups.find((item) => item.key === plantSelectionKey(plant));
  const form = useFormLeave({ dirty, submit, discard: onCancel });

  useEffect(() => {
    if (group) return;
    let active = true;
    setCatalogue(undefined);
    void loadCatalogue(userId).then(
      (value) => {
        if (active) setCatalogue(value);
      },
      () => {
        if (active) setCatalogue(null);
      },
    );
    return () => {
      active = false;
    };
  }, [group, retry, userId]);

  function choose(key: string) {
    if (!catalogue) return;
    const cultivar = key.startsWith('cultivar:')
      ? catalogue.cultivars?.find((item) => item.id === key.slice(9))
      : undefined;
    const crop = catalogue.plants.find((item) => item.id === (cultivar?.plantTypeId ?? key));
    if (!crop) return;
    const next = snapshotPlant(crop, catalogue, cultivar);
    const matching = groups.find((item) => item.key === plantSelectionKey(next));
    setPlant(next);
    setCount(matching?.manual ? String(matching.manual) : '');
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
    onSave(plant, number);
    return true;
  }

  return (
    <form ref={form} onSubmit={submit} className="space-y-4">
      {!group &&
        (catalogue ? (
          <CropCultivarFields catalogue={catalogue} plant={plant} onPlant={choose} idPrefix="seedbed" />
        ) : catalogue === null ? (
          <>
            <p role="alert">{t('seedbed.catalogueFailed')}</p>
            <Button type="button" variant="secondary" onClick={() => setRetry((value) => value + 1)}>
              {t('translation.retry')}
            </Button>
          </>
        ) : (
          <p role="status">{t('catalogue.loadingReference')}</p>
        ))}
      {plant && (
        <>
          {selected && selected.linked > 0 && (
            <p className="text-sm">{t('seedbed.forGarden', { count: selected.linked })}</p>
          )}
          <NumberField
            id="seedbed-manual-quantity"
            label={t(selected?.linked ? 'seedbed.bufferSeeds' : 'seedbed.manualSeeds')}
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
            {invalidCount && <p role="alert">{t('seedbed.countInvalid')}</p>}
            <Button type="submit" disabled={disabled}>
              {t('catalogue.save')}
            </Button>
          </div>
          {!!selected?.manual && (
            <Button type="button" variant="secondary" disabled={disabled} onClick={() => onSave(plant, 0)}>
              {t(selected.linked ? 'seedbed.removeBuffer' : 'seedbed.removeManual')}
            </Button>
          )}
        </>
      )}
    </form>
  );
}
