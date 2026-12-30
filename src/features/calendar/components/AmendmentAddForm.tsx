import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { materialLine, validAmendmentGrams } from '@/domain/activities/amendments';
import type { AmendmentToSpread, NumberedArea } from '@/domain/activities/amendments';
import { amendmentMaterials } from '@/domain/catalogue/baseDressing';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { amendmentPlace, materialName } from '@/features/calendar/utils/amendmentText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useProductCatalogue } from '@/features/catalogue/products/hooks/useProductCatalogue';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { NumberField } from '@/shared/ui/NumberField';
import { Select } from '@/shared/ui/Select';
import { SelectField } from '@/shared/ui/SelectField';
import { StatusText } from '@/shared/ui/StatusText';
import { TextField } from '@/shared/ui/TextField';
import { GRAMS_PER_KG, massUnits } from '@/shared/units/mass';
import type { MassUnit } from '@/shared/units/mass';

type Props = { areas: readonly NumberedArea[]; onAdd: (line: AmendmentToSpread) => void };

type Entry = { material: string; name: string; area: string; amount: string; unit: MassUnit };

const emptyEntry: Entry = { material: '', name: '', area: '', amount: '', unit: 'kg' };

/** Adds a material of the catalogue by hand. It stands inside a form of its own, so Enter adds and sends nothing. */
export function AmendmentAddForm({ areas, onAdd }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { catalogue, loadFailed, retry } = useProductCatalogue();
  const [entry, setEntry] = useState(emptyEntry);
  // A page can hold this form once for each bed, so its fields take ids of their own.
  const scope = useId();
  const [refused, setRefused] = useState(false);
  const materials = catalogue ? amendmentMaterials(catalogue) : [];
  const change = (part: Partial<Entry>) => {
    setEntry((current) => ({ ...current, ...part }));
    setRefused(false);
  };

  function add() {
    const material = materials.find(({ key }) => key === entry.material);
    const grams = Number(entry.amount) * (entry.unit === 'kg' ? GRAMS_PER_KG : 1);
    setRefused(!material || !validAmendmentGrams(grams));
    if (!material || !validAmendmentGrams(grams)) return;
    const named = { ...material, name: entry.name.trim() || materialName(material, display) };
    onAdd(materialLine(named, grams, entry.area ? [entry.area] : [], crypto.randomUUID()));
    setEntry({ ...emptyEntry, area: entry.area, unit: entry.unit });
  }

  function addOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    add();
  }

  if (loadFailed)
    return (
      <div className="space-y-2">
        <p>{t('product.unavailable')}</p>
        <Button type="button" width="auto" variant="secondary" onClick={retry}>
          {t('common.retry')}
        </Button>
      </div>
    );
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <SelectField
        id={`${scope}-material`}
        label={t('amendment.material')}
        value={entry.material}
        onChange={(event) => change({ material: event.target.value })}
      >
        <option value="">{t('product.none')}</option>
        {materials.map((material) => (
          <option key={material.key} value={material.key}>
            {materialName(material, display)}
          </option>
        ))}
      </SelectField>
      <SelectField
        id={`${scope}-place`}
        label={t('amendment.place')}
        value={entry.area}
        onChange={(event) => change({ area: event.target.value })}
      >
        <option value="">{t('amendment.wholeBed')}</option>
        {areas.map((area) => (
          <option key={area.id} value={area.id}>
            {amendmentPlace([area], t, locale)}
          </option>
        ))}
      </SelectField>
      <TextField
        id={`${scope}-name`}
        label={t('amendment.productName')}
        maxLength={MAX_NAME_LENGTH}
        value={entry.name}
        onKeyDown={addOnEnter}
        onChange={(event) => change({ name: event.target.value })}
      />
      <NumberField
        id={`${scope}-amount`}
        label={t('amendment.total')}
        unit=""
        step="any"
        min={0}
        value={entry.amount}
        onKeyDown={addOnEnter}
        onChange={(event) => change({ amount: event.target.value })}
        after={
          <Select
            aria-label={t('product.unit')}
            className="min-h-12"
            value={entry.unit}
            values={massUnits}
            onChoose={(unit) => change({ unit })}
          >
            <option>g</option>
            <option>kg</option>
          </Select>
        }
      />
      {refused && (
        <div className="sm:col-span-2">
          <StatusText alert>{t('amendment.invalidAmount')}</StatusText>
        </div>
      )}
      <Button type="button" width="auto" variant="secondary" className="justify-self-start" onClick={add}>
        {t('amendment.add')}
      </Button>
    </div>
  );
}
