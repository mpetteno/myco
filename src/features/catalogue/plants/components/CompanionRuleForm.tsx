import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { targetKey } from '@/domain/catalogue/catalogue';
import type {
  CompanionRule,
  CompanionTarget,
  PlantFamily,
  PlantType,
  PlantCultivar,
  RuleDetails,
} from '@/domain/catalogue/catalogue';
import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

type CompanionRuleFormProps = {
  families: readonly PlantFamily[];
  plants: readonly PlantType[];
  cultivars?: readonly PlantCultivar[];
  fixedTarget?: CompanionTarget;
  current?: CompanionRule;
  onSave: (details: RuleDetails) => Promise<void>;
  cancelLabel?: string;
  onCancel: () => void;
  readOnly?: boolean;
};

export function CompanionRuleForm({
  families,
  plants,
  cultivars = [],
  fixedTarget,
  current,
  onSave,
  onCancel,
  cancelLabel,
  readOnly = false,
}: CompanionRuleFormProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [first, setFirst] = useState(current ? targetKey(current.first) : fixedTarget ? targetKey(fixedTarget) : '');
  const [second, setSecond] = useState(current ? targetKey(current.second) : '');
  const [relationship, setRelationship] = useState<CompanionRule['relationship']>(current?.relationship ?? 'companion');
  const [notes, setNotes] = useState(current?.notes ?? '');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const targets: { value: CompanionTarget; label: string }[] = [
    ...cultivars.map((item) => {
      const crop = plants.find((plant) => plant.id === item.plantTypeId);
      const name = display.name('plant_cultivars', item);
      return {
        value: { kind: 'cultivar' as const, id: item.id },
        label: crop ? `${display.name('plant_types', crop)} · ${name}` : name,
      };
    }),
    ...families.map((family) => ({
      value: { kind: 'family' as const, id: family.id },
      label: display.name('plant_families', family),
    })),
    ...plants.map((plant) => {
      const family = families.find((item) => item.id === plant.familyId);
      return {
        value: { kind: 'plant' as const, id: plant.id },
        label: `${display.name('plant_types', plant)} (${family ? display.name('plant_families', family) : t('catalogue.label.family')})`,
      };
    }),
  ];
  const options = (
    <>
      <option value="">{t('catalogue.chooseLinkedPlant')}</option>
      <optgroup label={t('translation.families')}>
        {targets
          .filter((item) => item.value.kind === 'family')
          .map((item) => (
            <option key={targetKey(item.value)} value={targetKey(item.value)}>
              {item.label}
            </option>
          ))}
      </optgroup>
      <optgroup label={t('catalogue.crops')}>
        {targets
          .filter((item) => item.value.kind === 'plant')
          .map((item) => (
            <option key={targetKey(item.value)} value={targetKey(item.value)}>
              {item.label}
            </option>
          ))}
      </optgroup>
      <optgroup label={t('translation.cultivars')}>
        {targets
          .filter((item) => item.value.kind === 'cultivar')
          .map((item) => (
            <option key={targetKey(item.value)} value={targetKey(item.value)}>
              {item.label}
            </option>
          ))}
      </optgroup>
    </>
  );
  const [originalFields, setOriginalFields] = useState(() => JSON.stringify([first, second, relationship, notes]));
  const formRef = useFormLeave({
    dirty: !readOnly && JSON.stringify([first, second, relationship, notes]) !== originalFields,
    pending,
    submit,
    discard: onCancel,
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || readOnly) return;
    const a = targets.find((item) => targetKey(item.value) === first)?.value;
    const b = targets.find((item) => targetKey(item.value) === second)?.value;
    if (!a || !b) {
      setError(t('translation.bothTargets'));
      return;
    }
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await onSave({ first: a, second: b, relationship, notes });
      setOriginalFields(JSON.stringify([first, second, relationship, notes]));
      setMessage(t('translation.catalogueSaved'));
      return true;
    } catch (problem) {
      setError(catalogueErrorMessage(problem, t));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4">
      <CatalogueBack onBack={onCancel} disabled={pending} label={cancelLabel} />
      <h3 className="font-semibold">
        {t(!current ? 'translation.addRule' : readOnly ? 'translation.rule' : 'translation.editRule')}
      </h3>
      <SelectField
        id="companion-first"
        label={t('translation.target')}
        value={first}
        required
        disabled={pending || readOnly || !!fixedTarget}
        onChange={(event) => setFirst(event.target.value)}
      >
        {options}
      </SelectField>
      <SelectField
        id="companion-second"
        label={t('catalogue.companionTarget')}
        value={second}
        required
        disabled={pending || readOnly}
        onChange={(event) => setSecond(event.target.value)}
      >
        {options}
      </SelectField>
      <SelectField
        id="companion-relationship"
        label={t('translation.rule')}
        value={relationship}
        disabled={pending || readOnly}
        onChange={(event) => setRelationship(event.target.value as CompanionRule['relationship'])}
      >
        <option value="companion">{t('catalogue.companionSuggestion')}</option>
        <option value="caution">{t('translation.caution')}</option>
      </SelectField>
      <CatalogueLanguageField
        entity={'companion_rules'}
        current={current}
        field="notes"
        label={t('translation.reason')}
        sourceValue={notes}
        disabled={pending}
        readOnly={readOnly}
      >
        <TextField
          id="companion-notes"
          label={t('translation.reason')}
          maxLength={MAX_NOTES_LENGTH}
          value={
            readOnly && current
              ? display.field('companion_rules', { id: current.id, version: current.version }, 'notes', notes)
              : notes
          }
          disabled={pending || readOnly}
          onChange={(event) => setNotes(event.target.value)}
        />
      </CatalogueLanguageField>
      <Hint>{t('translation.ruleHelp')}</Hint>
      <ErrorText role="alert">{error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {message}
      </p>
      {!readOnly && (
        <div data-phone-form-actions>
          <Button type="submit" disabled={pending}>
            {pending ? t('translation.savingEntry') : t('translation.saveRule')}
          </Button>
        </div>
      )}
    </form>
  );
}
